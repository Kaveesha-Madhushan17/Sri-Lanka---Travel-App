"""Tests for admin authorization, CRUD, and mocked Cloudinary image upload."""

from unittest.mock import AsyncMock

from app.services import image_service


def _login_admin(client):
    res = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminPass123!"},
    )
    assert res.status_code == 200
    assert res.json()["role"] == "admin"


def test_regular_user_cannot_access_admin_routes(client):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "regular@example.com",
            "password": "Password123!",
            "display_name": "Regular User",
        },
    )
    assert client.get("/api/v1/admin/places").status_code == 403
    assert client.post("/api/v1/admin/foods", json={}).status_code == 403


def test_admin_crud_for_places_foods_articles_and_routes(client):
    _login_admin(client)

    regions = client.get("/api/v1/regions").json()
    categories = client.get("/api/v1/categories").json()

    # 1. Place CRUD
    created_place = client.post(
        "/api/v1/admin/places",
        json={
            "name": "Pigeon Island",
            "slug": "pigeon-island",
            "region_id": regions[0]["id"],
            "category_ids": [categories[0]["id"]],
            "short_description": "Marine national park off Nilaveli.",
            "description": "Famous coral reef snorkelling island off Trincomalee.",
            "latitude": 8.721,
            "longitude": 81.204,
            "entry_fee_foreign_usd": 35,
            "entry_fee_local_lkr": 200,
            "best_time_to_visit": "May to September",
            "recommended_duration_hours": 3,
            "tips": ["Bring reef-safe sunscreen"],
            "tags": ["snorkelling", "reef"],
            "is_published": True,
        },
    )
    assert created_place.status_code == 201
    place_id = created_place.json()["id"]

    updated = client.patch(
        f"/api/v1/admin/places/{place_id}",
        json={"entry_fee_foreign_usd": 40},
    )
    assert updated.status_code == 200
    assert updated.json()["entry_fee_foreign_usd"] == 40.0

    assert client.delete(f"/api/v1/admin/places/{place_id}").status_code == 200

    # 2. Food CRUD
    food = client.post(
        "/api/v1/admin/foods",
        json={
            "name": "Watalappan",
            "slug": "watalappan",
            "description": "Spiced coconut custard pudding sweetened with kithul jaggery.",
            "spice_level": 1,
            "where_to_try": "Colombo bakeries and Muslim restaurants.",
        },
    )
    assert food.status_code == 201
    food_id = food.json()["id"]
    assert client.patch(f"/api/v1/admin/foods/{food_id}", json={"spice_level": 2}).status_code == 200
    assert client.delete(f"/api/v1/admin/foods/{food_id}").status_code == 200

    # 3. Article CRUD
    article = client.post(
        "/api/v1/admin/articles",
        json={
            "title": "Tipping Etiquette",
            "slug": "tipping-etiquette",
            "section": "culture",
            "content": "Small tips are appreciated at restaurants and for drivers.",
        },
    )
    assert article.status_code == 201
    article_id = article.json()["id"]
    assert (
        client.patch(f"/api/v1/admin/articles/{article_id}", json={"title": "Tipping Guide"}).status_code
        == 200
    )
    assert client.delete(f"/api/v1/admin/articles/{article_id}").status_code == 200

    # 4. Route CRUD
    route = client.post(
        "/api/v1/admin/routes",
        json={
            "from_location": "Galle",
            "to_location": "Mirissa",
            "mode": "tuk",
            "duration_minutes": 60,
            "approx_cost_lkr": 3500,
            "notes": "Coastal drive along A2.",
        },
    )
    assert route.status_code == 201
    route_id = route.json()["id"]
    assert client.patch(f"/api/v1/admin/routes/{route_id}", json={"duration_minutes": 55}).status_code == 200
    assert client.delete(f"/api/v1/admin/routes/{route_id}").status_code == 200


def test_admin_cloudinary_image_upload_replaces_place_image(client, monkeypatch):
    import asyncio
    from tests.conftest import _reset_schema_and_insert_data

    _login_admin(client)
    sigiriya = client.get("/api/v1/places/sigiriya").json()

    mock_upload = AsyncMock(
        return_value=image_service.UploadedImage(
            public_id="tour-sri/places/sigiriya_real",
            url="https://res.cloudinary.com/demo/image/upload/tour-sri/places/sigiriya_real.jpg",
        )
    )
    monkeypatch.setattr(image_service, "upload_image", mock_upload)
    monkeypatch.setattr(image_service, "delete_image", AsyncMock())

    try:
        res = client.post(
            "/api/v1/admin/images",
            data={
                "owner_type": "place",
                "owner_id": str(sigiriya["id"]),
                "alt_text": "Sigiriya sunrise view",
                "replace_existing": "true",
            },
            files={"file": ("sigiriya.jpg", b"\xff\xd8\xff\xe0fake-jpeg-bytes", "image/jpeg")},
        )
        assert res.status_code == 201
        uploaded = res.json()
        assert uploaded["cloudinary_public_id"] == "tour-sri/places/sigiriya_real"
        assert uploaded["url"].startswith("https://res.cloudinary.com/demo/")

        # Public place endpoint now returns the new Cloudinary cover image URL!
        refreshed = client.get("/api/v1/places/sigiriya").json()
        assert refreshed["cover_image_url"] == uploaded["url"]
    finally:
        asyncio.run(_reset_schema_and_insert_data())
