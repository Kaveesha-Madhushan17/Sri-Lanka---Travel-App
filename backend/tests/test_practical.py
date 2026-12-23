"""Tests for Phase 3 practical content endpoints: /foods, /articles, /routes."""


def test_list_foods_includes_spice_and_cover_image(client):
    res = client.get("/api/v1/foods")
    assert res.status_code == 200
    foods = res.json()
    assert len(foods) == 1
    assert foods[0]["slug"] == "kottu-roti"
    assert foods[0]["spice_level"] == 3
    assert foods[0]["cover_image_url"] == "https://example.com/kottu.jpg"


def test_list_articles_and_filter_by_section(client):
    all_articles = client.get("/api/v1/articles").json()
    assert len(all_articles) == 3

    culture = client.get("/api/v1/articles", params={"section": "culture"}).json()
    assert [a["slug"] for a in culture] == ["temple-dress-code"]

    essentials = client.get("/api/v1/articles", params={"section": "essentials"}).json()
    assert [a["slug"] for a in essentials] == ["eta-visa"]

    getting_around = client.get("/api/v1/articles", params={"section": "getting-around"}).json()
    assert [a["slug"] for a in getting_around] == ["tuktuk-fares"]

    # Invalid section triggers Pydantic validation error (422)
    assert client.get("/api/v1/articles", params={"section": "invalid"}).status_code == 422


def test_get_article_by_slug(client):
    res = client.get("/api/v1/articles/temple-dress-code")
    assert res.status_code == 200
    assert res.json()["title"] == "Temple Dress Code"

    assert client.get("/api/v1/articles/missing").status_code == 404


def test_list_routes_and_filter_by_mode(client):
    all_routes = client.get("/api/v1/routes").json()
    assert len(all_routes) == 2

    trains = client.get("/api/v1/routes", params={"mode": "train"}).json()
    assert len(trains) == 1
    assert trains[0]["from_location"] == "Colombo"
    assert trains[0]["to_location"] == "Kandy"
    assert trains[0]["approx_cost_lkr"] == 1500

    # Invalid transport mode triggers 422
    assert client.get("/api/v1/routes", params={"mode": "helicopter"}).status_code == 422
