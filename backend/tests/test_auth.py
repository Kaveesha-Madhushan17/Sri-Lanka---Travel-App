"""Tests for Phase 4 authentication: register, login, httpOnly cookies, refresh rotation, logout, rate limit."""

from app.core.rate_limit import auth_rate_limiter


def test_register_me_login_refresh_and_logout(client):
    # 1. Register creates user and sets httpOnly access + refresh cookies
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "traveller1@example.com",
            "password": "StrongPassword123!",
            "display_name": "Nimal Perera",
            "country": "Sri Lanka",
        },
    )
    assert reg.status_code == 201
    user = reg.json()
    assert user["email"] == "traveller1@example.com"
    assert user["role"] == "user"
    assert "password_hash" not in user
    assert "access_token" in client.cookies
    assert "refresh_token" in client.cookies

    # Duplicate email -> 409 Conflict
    dup = client.post(
        "/api/v1/auth/register",
        json={
            "email": "traveller1@example.com",
            "password": "StrongPassword123!",
            "display_name": "Duplicate",
        },
    )
    assert dup.status_code == 409

    # 2. /auth/me works via httpOnly cookie
    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["display_name"] == "Nimal Perera"

    # 3. Refresh token rotation issues a new refresh token and revokes the old one
    old_refresh = client.cookies.get("refresh_token")
    ref = client.post("/api/v1/auth/refresh")
    assert ref.status_code == 200
    new_refresh = client.cookies.get("refresh_token")
    assert new_refresh and new_refresh != old_refresh

    # Replaying the revoked old refresh token must fail (401)
    client.cookies.set("refresh_token", old_refresh)
    replay = client.post("/api/v1/auth/refresh")
    assert replay.status_code == 401

    # 4. Login with valid vs wrong password
    bad = client.post(
        "/api/v1/auth/login",
        json={"email": "traveller1@example.com", "password": "WrongPassword!"},
    )
    assert bad.status_code == 401

    good = client.post(
        "/api/v1/auth/login",
        json={"email": "traveller1@example.com", "password": "StrongPassword123!"},
    )
    assert good.status_code == 200

    # 5. Logout revokes session and clears cookies
    out = client.post("/api/v1/auth/logout")
    assert out.status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 401


def test_auth_rate_limiting_returns_429(client):
    auth_rate_limiter.reset()
    statuses = []
    for _ in range(auth_rate_limiter.max_requests + 1):
        res = client.post(
            "/api/v1/auth/login",
            json={"email": "nobody@example.com", "password": "wrong"},
        )
        statuses.append(res.status_code)
    assert statuses[-1] == 429
    assert all(code == 401 for code in statuses[:-1])
