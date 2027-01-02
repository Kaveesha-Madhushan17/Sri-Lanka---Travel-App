"""Authentication endpoints: register, login, refresh (with rotation), logout, me, Google OAuth."""

from datetime import UTC, datetime, timedelta
import secrets
from urllib.parse import urlencode

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from fastapi.responses import RedirectResponse
import httpx
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME, get_current_user
from app.core.config import settings
from app.core.rate_limit import auth_rate_limiter
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)
from app.db.session import get_db
from app.models import RefreshToken, User
from app.schemas.auth import AuthConfigOut, LoginIn, RegisterIn, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])

OAUTH_STATE_COOKIE = "google_oauth_state"


def _set_auth_cookies(response: Response, access_token: str, refresh_token: str) -> None:
    """Store both tokens in httpOnly cookies so JS cannot read them (XSS protection)."""
    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=settings.access_token_expire_minutes * 60,
        path="/",
    )
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=settings.refresh_token_expire_days * 24 * 3600,
        path="/api/v1/auth",  # refresh token is only sent to auth endpoints
    )


def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(ACCESS_COOKIE_NAME, path="/")
    response.delete_cookie(REFRESH_COOKIE_NAME, path="/api/v1/auth")


async def _issue_session(db: AsyncSession, response: Response, user: User) -> None:
    access_token = create_access_token(user.id, user.role)
    raw_refresh = generate_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_refresh_token(raw_refresh),
            expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_expire_days),
        )
    )
    await db.commit()
    _set_auth_cookies(response, access_token, raw_refresh)


@router.get("/config", response_model=AuthConfigOut)
async def auth_config() -> AuthConfigOut:
    """Let the frontend know which optional integrations are enabled."""
    return AuthConfigOut(
        google_oauth_enabled=settings.google_oauth_configured,
        cloudinary_enabled=settings.cloudinary_configured,
    )


@router.post(
    "/register",
    response_model=UserOut,
    status_code=201,
    dependencies=[Depends(auth_rate_limiter)],
)
async def register(
    body: RegisterIn,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    email = body.email.lower().strip()
    existing = await db.scalar(select(User).where(User.email == email))
    if existing is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists")

    user = User(
        email=email,
        password_hash=hash_password(body.password),
        display_name=body.display_name.strip(),
        country=body.country.strip() if body.country else None,
        role="user",
    )
    db.add(user)
    await db.flush()
    await _issue_session(db, response, user)
    await db.refresh(user)
    return user


@router.post(
    "/login",
    response_model=UserOut,
    dependencies=[Depends(auth_rate_limiter)],
)
async def login(
    body: LoginIn,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    email = body.email.lower().strip()
    user = await db.scalar(select(User).where(User.email == email))
    if user is None or not user.password_hash or not verify_password(body.password, user.password_hash):
        # Always return the same vague message to prevent account enumeration.
        raise HTTPException(status_code=401, detail="Invalid email or password")

    await _issue_session(db, response, user)
    return user


@router.post(
    "/refresh",
    response_model=UserOut,
    dependencies=[Depends(auth_rate_limiter)],
)
async def refresh(
    response: Response,
    db: AsyncSession = Depends(get_db),
    raw_refresh: str | None = Cookie(default=None, alias=REFRESH_COOKIE_NAME),
):
    """Refresh-token rotation: revokes the old token and issues a brand-new pair."""
    if not raw_refresh:
        raise HTTPException(status_code=401, detail="Missing refresh token")

    token_hash = hash_refresh_token(raw_refresh)
    stored = await db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
    if stored is None or stored.expires_at <= datetime.now(UTC):
        _clear_auth_cookies(response)
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")

    if stored.revoked:
        # Refresh-token reuse detection (OWASP): replay of an already-rotated token
        # indicates possible theft, so revoke ALL active sessions for this user.
        await db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == stored.user_id, RefreshToken.revoked.is_(False))
            .values(revoked=True)
        )
        await db.commit()
        _clear_auth_cookies(response)
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")

    user = await db.scalar(select(User).where(User.id == stored.user_id))
    if user is None:
        _clear_auth_cookies(response)
        raise HTTPException(status_code=401, detail="User not found")

    # Rotate: mark old refresh token as revoked before issuing the replacement.
    stored.revoked = True
    await _issue_session(db, response, user)
    return user


@router.post("/logout")
async def logout(
    response: Response,
    db: AsyncSession = Depends(get_db),
    raw_refresh: str | None = Cookie(default=None, alias=REFRESH_COOKIE_NAME),
) -> dict[str, str]:
    if raw_refresh:
        token_hash = hash_refresh_token(raw_refresh)
        stored = await db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
        if stored is not None:
            stored.revoked = True
            await db.commit()
    _clear_auth_cookies(response)
    return {"status": "logged_out"}


@router.get("/me", response_model=UserOut)
async def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.get("/google")
async def google_login():
    """Start Google OAuth 2.0 Authorization Code flow with a CSRF state cookie."""
    if not settings.google_oauth_configured:
        raise HTTPException(
            status_code=503,
            detail="Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.",
        )

    state = secrets.token_urlsafe(24)
    params = urlencode(
        {
            "client_id": settings.google_client_id,
            "redirect_uri": settings.google_redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "prompt": "select_account",
        }
    )
    redirect = RedirectResponse(f"https://accounts.google.com/o/oauth2/v2/auth?{params}")
    redirect.set_cookie(
        key=OAUTH_STATE_COOKIE,
        value=state,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=600,
        path="/api/v1/auth/google",
    )
    return redirect


@router.get("/google/callback")
async def google_callback(
    code: str,
    state: str,
    db: AsyncSession = Depends(get_db),
    state_cookie: str | None = Cookie(default=None, alias=OAUTH_STATE_COOKIE),
):
    """Exchange Google authorization code for user info, upsert user, and set auth cookies."""
    if not settings.google_oauth_configured:
        raise HTTPException(status_code=503, detail="Google OAuth is not configured")
    if not state_cookie or not secrets.compare_digest(state_cookie, state):
        raise HTTPException(status_code=400, detail="Invalid OAuth state")

    async with httpx.AsyncClient(timeout=10.0) as client:
        token_res = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": settings.google_redirect_uri,
                "grant_type": "authorization_code",
            },
        )
        if token_res.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to exchange Google OAuth code")
        google_access = token_res.json().get("access_token")

        userinfo_res = await client.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {google_access}"},
        )
        if userinfo_res.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to fetch Google user profile")
        info = userinfo_res.json()

    google_id = info.get("sub")
    email = (info.get("email") or "").lower().strip()
    email_verified = info.get("email_verified") is True
    display_name = info.get("name") or email.split("@")[0]
    if not google_id or not email:
        raise HTTPException(status_code=400, detail="Google profile missing required fields")

    user = await db.scalar(select(User).where(User.google_id == google_id))
    if user is None:
        user = await db.scalar(select(User).where(User.email == email))
        if user is not None:
            if not email_verified:
                raise HTTPException(
                    status_code=403,
                    detail="Google account email must be verified before linking to an existing account",
                )
            user.google_id = google_id
        else:
            user = User(
                email=email,
                password_hash=None,
                display_name=display_name,
                google_id=google_id,
                role="user",
            )
            db.add(user)
            await db.flush()

    redirect = RedirectResponse(f"{settings.frontend_url}/my-trips")
    redirect.delete_cookie(OAUTH_STATE_COOKIE, path="/api/v1/auth/google")
    await _issue_session(db, redirect, user)
    return redirect
