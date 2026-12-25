"""Tests for Phase 6: accommodations, 4-agent LangGraph Trip Planner + reflection loop, and saved itineraries."""

from unittest.mock import AsyncMock

from fastapi.testclient import TestClient

from app.ai import llm
from app.main import app
from app.services import weather_service

MOCK_WEATHER = {
    "current": {
        "temperature_2m": 29.0,
        "relative_humidity_2m": 70,
        "apparent_temperature": 31.5,
        "weather_code": 2,
        "wind_speed_10m": 10.0,
    }
}

MOCK_2DAY_PLAN = {
    "title": "2-Day Cultural Triangle & South Coast Taste",
    "summary": "A balanced March escape pairing Sigiriya with sunny Mirissa beaches.",
    "itinerary": [
        {
            "day": 1,
            "title": "Colombo to Sigiriya Rock Fortress",
            "base_town": "Sigiriya",
            "region_name": "Cultural Triangle",
            "travel_note": "Morning drive from Colombo to Sigiriya",
            "travel_minutes": 210,
            "travel_cost_lkr": 18000,
            "activities": [
                {
                    "time_of_day": "Afternoon",
                    "place_slug": "sigiriya",
                    "place_name": "Sigiriya Rock Fortress",
                    "summary": "Climb the ancient fortress in late afternoon light.",
                    "duration_hours": 3,
                }
            ],
            "stay_name": "Back of Beyond Sigiriya",
            "food_suggestion": "Rice & Curry",
            "culture_tip": "Carry water and avoid photographing frescoes.",
            "rainy_day_backup": "Visit Sigiriya Archaeological Museum.",
        },
        {
            "day": 2,
            "title": "Mirissa Coast & Departure",
            "base_town": "Mirissa",
            "region_name": "South Coast",
            "travel_note": "Transfer to Mirissa",
            "travel_minutes": 240,
            "travel_cost_lkr": 15000,
            "activities": [
                {
                    "time_of_day": "Morning",
                    "place_slug": "mirissa",
                    "place_name": "Mirissa",
                    "summary": "Morning whale-watching cruise and beach relaxation.",
                    "duration_hours": 4,
                }
            ],
            "stay_name": None,
            "food_suggestion": "Kottu Roti",
            "culture_tip": "Choose an ethical whale-watching operator.",
            "rainy_day_backup": "Relax at a beachfront café.",
        },
    ],
}


def test_list_accommodations_and_filters(client):
    all_stays = client.get("/api/v1/accommodations").json()
    assert len(all_stays) == 2

    medium = client.get("/api/v1/accommodations", params={"budget_tier": "medium"}).json()
    assert [s["slug"] for s in medium] == ["back-of-beyond-sigiriya"]
    assert medium[0]["price_per_night_usd"] == 78.0

    south = client.get("/api/v1/accommodations", params={"region": "south-coast"}).json()
    assert [s["slug"] for s in south] == ["pedlar-inn-galle"]


def test_multi_agent_langgraph_trip_planner_and_budget(client, monkeypatch):
    weather_service.clear_weather_cache()
    monkeypatch.setattr(weather_service, "_fetch_open_meteo", AsyncMock(return_value=MOCK_WEATHER))
    monkeypatch.setattr(llm, "generate_json", AsyncMock(return_value=MOCK_2DAY_PLAN))

    res = client.post(
        "/api/v1/plan",
        json={
            "days": 2,
            "interests": ["culture", "beach"],
            "budget": "medium",
            "start_city": "Colombo",
            "month": 3,
        },
    )
    assert res.status_code == 200
    body = res.json()

    assert body["days"] == 2
    assert len(body["itinerary"]) == 2
    assert body["revisions"] == 0

    # All 4 specialized LangGraph agents ran and logged tool calls
    agents = [step["agent"] for step in body["agent_trace"]]
    assert agents == [
        "Route Scout Agent",
        "Weather & Season Guard Agent",
        "Itinerary Architect Agent",
        "Budget & Feasibility Critic Agent",
    ]

    # Day 1 stay matched real DB accommodation ($78/night) and verified Sigiriya entry fee ($36)
    day1 = body["itinerary"][0]
    assert day1["stay"]["name"] == "Back of Beyond Sigiriya"
    assert day1["stay"]["price_per_night_usd"] == 78.0
    assert day1["activities"][0]["entry_fee_usd"] == 36.0
    assert day1["activities"][0]["latitude"] == 7.957

    # Exact deterministic budget breakdown:
    # Accommodation ($78) + Entry Fees ($36) + Transport ((18000+15000)/300 = $110) + Meals (2 * $35 = $70) = $294
    budget = body["budget_breakdown"]
    assert budget["accommodation_usd"] == 78.0
    assert budget["entry_fees_usd"] == 36.0
    assert budget["transport_usd"] == 110.0
    assert budget["meals_and_misc_usd"] == 70.0
    assert budget["total_usd"] == 294.0


def test_langgraph_critic_triggers_reflection_revision_loop(client, monkeypatch):
    weather_service.clear_weather_cache()
    monkeypatch.setattr(weather_service, "_fetch_open_meteo", AsyncMock(return_value=MOCK_WEATHER))

    # 1st LLM response returns only 1 day (invalid for a 2-day request!) -> Critic triggers revision loop!
    bad_first_draft = {
        "title": "Incomplete 1-Day Draft",
        "summary": "Too short.",
        "itinerary": [MOCK_2DAY_PLAN["itinerary"][0]],
    }
    mock_json = AsyncMock(side_effect=[bad_first_draft, MOCK_2DAY_PLAN])
    monkeypatch.setattr(llm, "generate_json", mock_json)

    res = client.post(
        "/api/v1/plan",
        json={
            "days": 2,
            "interests": ["culture"],
            "budget": "medium",
            "start_city": "Colombo",
            "month": 3,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert mock_json.await_count == 2
    assert body["revisions"] == 1
    assert len(body["itinerary"]) == 2
    assert any("Revised itinerary (Revision #1)" in s["action"] for s in body["agent_trace"])


def test_save_list_and_delete_itineraries_isolated_per_user(client, monkeypatch):
    # Unauthenticated -> 401
    assert client.get("/api/v1/itineraries").status_code == 401

    weather_service.clear_weather_cache()
    monkeypatch.setattr(weather_service, "_fetch_open_meteo", AsyncMock(return_value=MOCK_WEATHER))
    monkeypatch.setattr(llm, "generate_json", AsyncMock(return_value=MOCK_2DAY_PLAN))

    prefs = {
        "days": 2,
        "interests": ["culture", "beach"],
        "budget": "medium",
        "start_city": "Colombo",
        "month": 3,
    }
    plan = client.post("/api/v1/plan", json=prefs).json()

    # Register traveller & save itinerary
    assert (
        client.post(
            "/api/v1/auth/register",
            json={
                "email": "planner_a@example.com",
                "password": "Password123!",
                "display_name": "Planner A",
            },
        ).status_code
        == 201
    )
    saved = client.post(
        "/api/v1/itineraries",
        json={"title": plan["title"], "preferences": prefs, "plan": plan},
    )
    assert saved.status_code == 201
    itin_id = saved.json()["id"]

    my_list = client.get("/api/v1/itineraries").json()
    assert len(my_list) == 1
    assert my_list[0]["id"] == itin_id

    # Separate user must NOT see or delete Planner A's itinerary
    with TestClient(app) as other:
        other.post(
            "/api/v1/auth/register",
            json={
                "email": "planner_b@example.com",
                "password": "Password123!",
                "display_name": "Planner B",
            },
        )
        assert other.get("/api/v1/itineraries").json() == []
        assert other.delete(f"/api/v1/itineraries/{itin_id}").status_code == 404

    assert client.delete(f"/api/v1/itineraries/{itin_id}").status_code == 200
    assert client.get("/api/v1/itineraries").json() == []


def test_sprint_c_single_day_replan_grounds_fees_and_recalculates_budget(client, monkeypatch):
    """POST /api/v1/plan/replan-day replaces only the target day, grounds DB fees, and updates totals."""
    weather_service.clear_weather_cache()
    monkeypatch.setattr(weather_service, "_fetch_open_meteo", AsyncMock(return_value=MOCK_WEATHER))
    monkeypatch.setattr(llm, "generate_json", AsyncMock(return_value=MOCK_2DAY_PLAN))

    prefs = {
        "days": 2,
        "interests": ["culture", "beach"],
        "budget": "medium",
        "start_city": "Colombo",
        "month": 3,
    }
    original = client.post("/api/v1/plan", json=prefs).json()
    assert original["revisions"] == 0

    mock_replanned_day2 = {
        "day": 2,
        "title": "Sheltered Cultural & Spice Morning (Rain Backup)",
        "base_town": "Mirissa",
        "region_name": "South Coast",
        "travel_note": "Short sheltered tuk-tuk transfers",
        "travel_minutes": 45,
        "travel_cost_lkr": 3000,
        "activities": [
            {
                "time_of_day": "Morning",
                "place_slug": "arugam-bay",
                "place_name": "Arugam Bay",
                "summary": "Indoor coastal café and craft gallery visit.",
                "duration_hours": 2.5,
            }
        ],
        "stay_name": None,
        "food_suggestion": "Hot Egg Hoppers & Ginger Tea",
        "culture_tip": "Carry a small umbrella for sudden southern showers.",
        "rainy_day_backup": "Cooking class in town.",
    }
    monkeypatch.setattr(llm, "generate_json", AsyncMock(return_value=mock_replanned_day2))

    res = client.post(
        "/api/v1/plan/replan-day",
        json={
            "plan": original,
            "day_number": 2,
            "reason": "Heavy rain — switch to indoor cultural backup",
        },
    )
    assert res.status_code == 200
    updated = res.json()
    assert updated["revisions"] == 1
    assert updated["itinerary"][0]["title"] == original["itinerary"][0]["title"]
    assert updated["itinerary"][1]["title"] == "Sheltered Cultural & Spice Morning (Rain Backup)"
    # Transport cost dropped from 15000 LKR -> 3000 LKR on Day 2, so total USD must be lower!
    assert updated["budget_breakdown"]["transport_usd"] < original["budget_breakdown"]["transport_usd"]
    assert updated["agent_trace"][-1]["agent"] == "Event-Driven Re-Planner Agent"


def test_sprint_c_proactive_weather_alerts_update_and_public_share_link(client, monkeypatch):
    """Tests GET /weather-alerts (rain detection), PUT /itineraries/{id}, and public GET /shared/{token}."""
    weather_service.clear_weather_cache()
    monkeypatch.setattr(weather_service, "_fetch_open_meteo", AsyncMock(return_value=MOCK_WEATHER))
    monkeypatch.setattr(llm, "generate_json", AsyncMock(return_value=MOCK_2DAY_PLAN))

    prefs = {
        "days": 2,
        "interests": ["culture", "beach"],
        "budget": "medium",
        "start_city": "Colombo",
        "month": 3,
    }
    plan = client.post("/api/v1/plan", json=prefs).json()

    assert (
        client.post(
            "/api/v1/auth/register",
            json={
                "email": "sharer@example.com",
                "password": "Password123!",
                "display_name": "Kaveesha Traveller",
            },
        ).status_code
        == 201
    )
    saved = client.post(
        "/api/v1/itineraries",
        json={"title": plan["title"], "preferences": prefs, "plan": plan},
    ).json()
    itin_id = saved["id"]
    share_token = saved["share_token"]

    # 1. Public share link works WITHOUT authentication and never leaks email!
    with TestClient(app) as anon:
        pub = anon.get(f"/api/v1/itineraries/shared/{share_token}")
        assert pub.status_code == 200
        pub_body = pub.json()
        assert pub_body["title"] == plan["title"]
        assert pub_body["owner_name"] == "Kaveesha Traveller"
        assert "email" not in pub_body
        assert anon.get("/api/v1/itineraries/shared/invalid-token-xyz").status_code == 404

    # 2. Proactive Weather Guardian detects live rain (WMO code 63 = Moderate rain)
    rainy_weather = {
        "current": {
            "temperature_2m": 22.0,
            "relative_humidity_2m": 92,
            "apparent_temperature": 23.0,
            "weather_code": 63,
            "wind_speed_10m": 18.0,
        }
    }
    weather_service.clear_weather_cache()
    monkeypatch.setattr(weather_service, "_fetch_open_meteo", AsyncMock(return_value=rainy_weather))

    alerts_res = client.get(f"/api/v1/itineraries/{itin_id}/weather-alerts")
    assert alerts_res.status_code == 200
    alerts_body = alerts_res.json()
    assert alerts_body["checked_days"] == 2
    assert alerts_body["rain_alert_count"] >= 1
    assert any(d["rain_risk"] and d["recommended_action"] for d in alerts_body["days"])

    # 3. Owner can persist updated itinerary via PUT; another user cannot (404)
    updated_plan = {**plan, "title": "Updated Rain-Safe Sri Lanka Trip"}
    put_res = client.put(
        f"/api/v1/itineraries/{itin_id}",
        json={"title": "Updated Rain-Safe Sri Lanka Trip", "plan": updated_plan},
    )
    assert put_res.status_code == 200
    assert put_res.json()["title"] == "Updated Rain-Safe Sri Lanka Trip"

    with TestClient(app) as other:
        other.post(
            "/api/v1/auth/register",
            json={
                "email": "intruder@example.com",
                "password": "Password123!",
                "display_name": "Other User",
            },
        )
        assert (
            other.put(
                f"/api/v1/itineraries/{itin_id}",
                json={"title": "Hacked", "plan": updated_plan},
            ).status_code
            == 404
        )
        assert other.get(f"/api/v1/itineraries/{itin_id}/weather-alerts").status_code == 404
