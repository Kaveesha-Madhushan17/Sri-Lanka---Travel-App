"""Tests for user-scoped /api/v1/favourites endpoints."""

from fastapi.testclient import TestClient

from app.main import app


def test_favourites_require_authentication(client):
    assert client.get("/api/v1/favourites").status_code == 401
    assert client.post("/api/v1/favourites/1").status_code == 401


def test_user_can_save_list_and_remove_favourite_isolated_per_user(client):
    # Find Sigiriya's ID
    sigiriya = client.get("/api/v1/places/sigiriya").json()
    place_id = sigiriya["id"]

    # Register User A and save Sigiriya
    assert (
        client.post(
            "/api/v1/auth/register",
            json={
                "email": "user_a@example.com",
                "password": "Password123!",
                "display_name": "User A",
            },
        ).status_code
        == 201
    )
    save_res = client.post(f"/api/v1/favourites/{place_id}")
    assert save_res.status_code == 201

    favs_a = client.get("/api/v1/favourites").json()
    assert [p["slug"] for p in favs_a] == ["sigiriya"]

    # Register User B in a separate TestClient cookie jar: must NOT see User A's favourites
    with TestClient(app) as client_b:
        assert (
            client_b.post(
                "/api/v1/auth/register",
                json={
                    "email": "user_b@example.com",
                    "password": "Password123!",
                    "display_name": "User B",
                },
            ).status_code
            == 201
        )
        assert client_b.get("/api/v1/favourites").json() == []

    # User A removes Sigiriya
    del_res = client.delete(f"/api/v1/favourites/{place_id}")
    assert del_res.status_code == 200
    assert client.get("/api/v1/favourites").json() == []
