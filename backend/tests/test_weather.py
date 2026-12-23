"""Tests for GET /api/v1/weather with mocked Open-Meteo calls and TTL caching."""

from unittest.mock import AsyncMock

import pytest

from app.services import weather_service

MOCK_OPEN_METEO_PAYLOAD = {
    "latitude": 7.96,
    "longitude": 80.76,
    "current": {
        "temperature_2m": 30.4,
        "relative_humidity_2m": 72,
        "apparent_temperature": 33.8,
        "weather_code": 2,
        "wind_speed_10m": 11.5,
    },
}


@pytest.fixture(autouse=True)
def reset_weather_cache():
    weather_service.clear_weather_cache()
    yield
    weather_service.clear_weather_cache()


def test_weather_fetches_and_caches_response(client, monkeypatch):
    mock_fetch = AsyncMock(return_value=MOCK_OPEN_METEO_PAYLOAD)
    monkeypatch.setattr(weather_service, "_fetch_open_meteo", mock_fetch)

    # First call -> cache miss (calls mocked Open-Meteo once)
    res1 = client.get("/api/v1/weather", params={"lat": 7.9570, "lng": 80.7603})
    assert res1.status_code == 200
    body1 = res1.json()
    assert body1["temperature_c"] == 30.4
    assert body1["feels_like_c"] == 33.8
    assert body1["humidity_percent"] == 72
    assert body1["wind_speed_kmh"] == 11.5
    assert body1["condition"] == "Partly cloudy"
    assert body1["icon"] == "cloud-sun"
    assert body1["cached"] is False
    assert mock_fetch.await_count == 1

    # Second call with nearby coordinates (rounds to same 2-decimal cell 7.96, 80.76) -> cache hit!
    res2 = client.get("/api/v1/weather", params={"lat": 7.9581, "lng": 80.7611})
    assert res2.status_code == 200
    body2 = res2.json()
    assert body2["cached"] is True
    assert body2["temperature_c"] == 30.4
    # Upstream Open-Meteo was NOT called a second time
    assert mock_fetch.await_count == 1


def test_weather_refetches_after_ttl_expiry(client, monkeypatch):
    mock_fetch = AsyncMock(return_value=MOCK_OPEN_METEO_PAYLOAD)
    monkeypatch.setattr(weather_service, "_fetch_open_meteo", mock_fetch)

    fake_clock = [1000.0]
    monkeypatch.setattr(weather_service.time, "monotonic", lambda: fake_clock[0])

    r1 = client.get("/api/v1/weather", params={"lat": 6.03, "lng": 80.22})
    assert r1.status_code == 200 and r1.json()["cached"] is False

    # Advance virtual clock past the 20-minute TTL
    fake_clock[0] += weather_service.WEATHER_CACHE_TTL_SECONDS + 1

    r2 = client.get("/api/v1/weather", params={"lat": 6.03, "lng": 80.22})
    assert r2.status_code == 200 and r2.json()["cached"] is False
    assert mock_fetch.await_count == 2


def test_weather_returns_502_when_open_meteo_fails(client, monkeypatch):
    mock_fetch = AsyncMock(side_effect=weather_service.WeatherUpstreamError("timeout"))
    monkeypatch.setattr(weather_service, "_fetch_open_meteo", mock_fetch)

    res = client.get("/api/v1/weather", params={"lat": 7.95, "lng": 80.76})
    assert res.status_code == 502


def test_weather_rejects_invalid_coordinates(client):
    assert client.get("/api/v1/weather", params={"lat": 95, "lng": 80}).status_code == 422
    assert client.get("/api/v1/weather", params={"lat": 7, "lng": 200}).status_code == 422
    assert client.get("/api/v1/weather").status_code == 422
