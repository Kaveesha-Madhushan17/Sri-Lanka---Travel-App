"""Security hardening regression tests.

Verifies:
1. Security headers (X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy).
2. Production config guard rejects default JWT_SECRET_KEY / insecure cookies.
3. Stored XSS defense: DayStay rejects non-http(s) URLs (e.g. javascript:).
4. Refresh-token reuse detection: replaying a revoked token revokes all active sessions.
5. Admin image upload magic-byte verification rejects spoofed MIME files.
6. AI endpoints enforce rate limiting (HTTP 429).
"""

from pydantic import ValidationError
import pytest

from app.core.config import Settings
from app.core.rate_limit import ai_rate_limiter
from app.schemas.planning import DayStay
from app.services import image_service


def test_security_headers_present_on_api_responses(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert "camera=()" in (res.headers.get("permissions-policy") or "")


def test_production_config_guard_rejects_default_jwt_secret():
    prod_bad_secret = Settings(
        environment="production",
        jwt_secret_key="dev-insecure-change-me-in-production-32bytes",
        cookie_secure=True,
    )
    with pytest.raises(RuntimeError, match="JWT_SECRET_KEY"):
        prod_bad_secret.validate_production_security()

    prod_insecure_cookie = Settings(
        environment="production",
        jwt_secret_key="a" * 40,
        cookie_secure=False,
    )
    with pytest.raises(RuntimeError, match="COOKIE_SECURE"):
        prod_insecure_cookie.validate_production_security()

    prod_valid = Settings(
        environment="production",
        jwt_secret_key="a" * 40,
        cookie_secure=True,
    )
    prod_valid.validate_production_security()


def test_day_stay_rejects_javascript_url():
    with pytest.raises(ValidationError):
        DayStay(
            name="Test Villa",
            town="Galle",
            stay_type="boutique",
            budget_tier="medium",
            price_per_night_usd=80,
            check_live_prices_url="javascript:alert(1)",
        )

    valid = DayStay(
        name="Test Villa",
        town="Galle",
        stay_type="boutique",
        budget_tier="medium",
        price_per_night_usd=80,
        check_live_prices_url="https://www.google.com/travel/search?q=Galle",
    )
    assert valid.check_live_prices_url.startswith("https://")


def test_image_service_rejects_spoofed_magic_bytes():
    assert image_service.detect_image_mime(b"<html>not a real jpeg</html>") is None
    assert image_service.detect_image_mime(b"\xff\xd8\xff\xe0fake-jpeg-header") == "image/jpeg"
    assert image_service.detect_image_mime(b"\x89PNG\r\n\x1a\nrest") == "image/png"
    assert image_service.detect_image_mime(b"RIFF\x00\x00\x00\x00WEBPdata") == "image/webp"


def test_refresh_token_reuse_revokes_active_session(client):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "reuse-test@example.com",
            "password": "StrongPassword123!",
            "display_name": "Reuse Tester",
        },
    )
    assert reg.status_code == 201
    token_v1 = client.cookies.get("refresh_token")
    assert token_v1

    # Rotate token_v1 -> token_v2
    rot = client.post("/api/v1/auth/refresh")
    assert rot.status_code == 200
    token_v2 = client.cookies.get("refresh_token")
    assert token_v2 and token_v2 != token_v1

    # Attacker replays the already-revoked token_v1 -> must fail AND revoke token_v2!
    client.cookies.clear()
    replay = client.post("/api/v1/auth/refresh", headers={"Cookie": f"refresh_token={token_v1}"})
    assert replay.status_code == 401

    # Now even token_v2 must be rejected because reuse detection killed the session family.
    client.cookies.clear()
    after_revoke = client.post(
        "/api/v1/auth/refresh", headers={"Cookie": f"refresh_token={token_v2}"}
    )
    assert after_revoke.status_code == 401


def test_ai_rate_limiter_enforces_429(client):
    ai_rate_limiter.reset()
    # Hit /api/v1/lens/analyze with invalid tiny payload (fast 400) until rate limit trips.
    statuses = []
    for _ in range(ai_rate_limiter.max_requests + 1):
        res = client.post(
            "/api/v1/lens/analyze",
            files={"file": ("bad.txt", b"not-an-image", "text/plain")},
        )
        statuses.append(res.status_code)
    assert statuses[-1] == 429
