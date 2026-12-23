"""Tests for /places (including Phase 2 search & filters), /regions and /categories."""


def test_list_places_returns_only_published(client):
    res = client.get("/api/v1/places")
    assert res.status_code == 200
    body = res.json()
    slugs = [p["slug"] for p in body["items"]]
    assert slugs == ["arugam-bay", "mirissa", "sigiriya"]  # ordered by name; draft excluded
    assert body["total"] == 3


def test_list_places_includes_region_categories_and_cover(client):
    sigiriya = next(p for p in client.get("/api/v1/places").json()["items"] if p["slug"] == "sigiriya")
    assert sigiriya["region"]["slug"] == "cultural-triangle"
    assert [c["slug"] for c in sigiriya["categories"]] == ["culture-heritage"]
    assert sigiriya["cover_image_url"] == "https://example.com/s.jpg"


def test_list_places_pagination(client):
    body = client.get("/api/v1/places", params={"limit": 1, "offset": 1}).json()
    assert [p["slug"] for p in body["items"]] == ["mirissa"]
    assert body["total"] == 3
    assert body["limit"] == 1 and body["offset"] == 1


def test_list_places_rejects_invalid_limit_and_month(client):
    assert client.get("/api/v1/places", params={"limit": 0}).status_code == 422
    assert client.get("/api/v1/places", params={"limit": 101}).status_code == 422
    assert client.get("/api/v1/places", params={"month": 0}).status_code == 422
    assert client.get("/api/v1/places", params={"month": 13}).status_code == 422


def test_search_places_by_name_description_and_tags(client):
    # Match on name
    by_name = client.get("/api/v1/places", params={"q": "Sigiriya"}).json()
    assert [p["slug"] for p in by_name["items"]] == ["sigiriya"]

    # Match on description (stemmed: "frescoes" / "palace")
    by_desc = client.get("/api/v1/places", params={"q": "frescoes palace"}).json()
    assert [p["slug"] for p in by_desc["items"]] == ["sigiriya"]

    # Match on tags ("unesco", "whales")
    by_tag = client.get("/api/v1/places", params={"q": "unesco"}).json()
    assert [p["slug"] for p in by_tag["items"]] == ["sigiriya"]

    by_whale = client.get("/api/v1/places", params={"q": "whale"}).json()
    assert [p["slug"] for p in by_whale["items"]] == ["mirissa"]


def test_filter_places_by_category_region_and_month(client):
    # Filter by category
    beaches = client.get("/api/v1/places", params={"category": "beach"}).json()
    assert [p["slug"] for p in beaches["items"]] == ["arugam-bay", "mirissa"]

    # Filter by region
    south = client.get("/api/v1/places", params={"region": "south-coast"}).json()
    assert [p["slug"] for p in south["items"]] == ["mirissa"]

    # Phase 2 "Done when" check: filtering "Beach + August (month=8)" shows east coast places
    beach_aug = client.get("/api/v1/places", params={"category": "beach", "month": 8}).json()
    assert [p["slug"] for p in beach_aug["items"]] == ["arugam-bay"]
    assert beach_aug["total"] == 1


def test_get_place_detail(client):
    res = client.get("/api/v1/places/sigiriya")
    assert res.status_code == 200
    place = res.json()
    assert place["entry_fee_foreign_usd"] == 36.0
    assert place["entry_fee_local_lkr"] == 100
    assert place["best_time_to_visit"] == "Early morning"
    assert place["recommended_duration_hours"] == 3.0
    assert place["tips"] == ["Start early"]
    assert place["images"][0]["url"] == "https://example.com/s.jpg"


def test_get_place_not_found(client):
    assert client.get("/api/v1/places/does-not-exist").status_code == 404


def test_unpublished_place_is_hidden(client):
    assert client.get("/api/v1/places/draft-place").status_code == 404


def test_list_regions(client):
    regions = client.get("/api/v1/regions").json()
    assert [r["slug"] for r in regions] == ["cultural-triangle", "east-coast", "south-coast"]
    assert regions[2]["best_months"] == [12, 1, 2, 3, 4]


def test_list_categories(client):
    categories = client.get("/api/v1/categories").json()
    assert {c["slug"] for c in categories} == {"beach", "culture-heritage"}


def test_seed_script_data_is_searchable(client):
    """Seed the real seed_data/*.json via seed.py's upsert path and verify FTS queries."""
    import asyncio
    from scripts.seed import seed_db
    from tests.conftest import TestSession, _reset_schema_and_insert_data

    async def _run_seed():
        async with TestSession() as db:
            await seed_db(db)

    try:
        asyncio.run(_run_seed())

        surf = client.get("/api/v1/places", params={"q": "surf"}).json()
        surf_slugs = {p["slug"] for p in surf["items"]}
        assert "arugam-bay" in surf_slugs
        assert "mirissa" in surf_slugs

        whales = client.get("/api/v1/places", params={"q": "whales"}).json()
        assert "mirissa" in {p["slug"] for p in whales["items"]}

        unesco = client.get("/api/v1/places", params={"q": "unesco"}).json()
        assert "sigiriya" in {p["slug"] for p in unesco["items"]}
    finally:
        # Restore the small baseline fixture dataset so other tests stay isolated.
        asyncio.run(_reset_schema_and_insert_data())
