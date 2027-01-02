"""Weather service: calls the free Open-Meteo API with in-memory TTL caching.

Why proxy + cache in the backend instead of calling Open-Meteo from the browser?
1. Rate limits & reliability: 100 visitors opening /destinations/sigiriya within
   20 minutes trigger only ONE upstream HTTP call to Open-Meteo.
2. Fast responses: cache hits return in <1 ms instead of waiting 200-500 ms for
   an external API over the internet.
3. Clean abstraction: if we ever switch weather providers, only this file changes.
"""

from datetime import UTC, datetime
import time

import httpx

from app.schemas import WeatherOut

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
# 20 minutes TTL (Time-To-Live), right in the 15-30 minute target window.
WEATHER_CACHE_TTL_SECONDS = 20 * 60

# Maps WMO weather interpretation codes returned by Open-Meteo to human labels + UI icon keys.
WMO_WEATHER_CODES: dict[int, tuple[str, str]] = {
    0: ("Clear sky", "sun"),
    1: ("Mainly clear", "sun"),
    2: ("Partly cloudy", "cloud-sun"),
    3: ("Overcast", "cloud"),
    45: ("Foggy", "cloud-fog"),
    48: ("Depositing rime fog", "cloud-fog"),
    51: ("Light drizzle", "cloud-drizzle"),
    53: ("Moderate drizzle", "cloud-drizzle"),
    55: ("Dense drizzle", "cloud-drizzle"),
    61: ("Slight rain", "cloud-rain"),
    63: ("Moderate rain", "cloud-rain"),
    65: ("Heavy rain", "cloud-rain"),
    71: ("Slight snow", "cloud-snow"),
    80: ("Slight rain showers", "cloud-rain"),
    81: ("Moderate rain showers", "cloud-rain"),
    82: ("Heavy rain showers", "cloud-rain"),
    95: ("Thunderstorm", "cloud-lightning"),
    96: ("Thunderstorm with hail", "cloud-lightning"),
    99: ("Heavy thunderstorm with hail", "cloud-lightning"),
}

# In-memory cache: {(rounded_lat, rounded_lng): (expires_at_monotonic, WeatherOut)}
# Bounded by MAX_WEATHER_CACHE_ENTRIES so random coordinate requests cannot exhaust memory.
MAX_WEATHER_CACHE_ENTRIES = 500
_weather_cache: dict[tuple[float, float], tuple[float, WeatherOut]] = {}


class WeatherUpstreamError(Exception):
    """Raised when Open-Meteo fails or returns unexpected data."""


def clear_weather_cache() -> None:
    """Empty the in-memory cache (used by tests)."""
    _weather_cache.clear()


def _cache_key(lat: float, lng: float) -> tuple[float, float]:
    # Rounding to 2 decimals (~1.1 km grid) lets nearby places share a cache entry.
    return (round(lat, 2), round(lng, 2))


def describe_wmo_code(code: int) -> tuple[str, str]:
    return WMO_WEATHER_CODES.get(code, ("Changing weather", "cloud"))


async def _fetch_open_meteo(lat: float, lng: float) -> dict:
    """Execute the outbound async HTTP GET request to Open-Meteo."""
    params = {
        "latitude": lat,
        "longitude": lng,
        "current": (
            "temperature_2m,relative_humidity_2m,"
            "apparent_temperature,weather_code,wind_speed_10m"
        ),
        "timezone": "Asia/Colombo",
    }
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.get(OPEN_METEO_URL, params=params)
            response.raise_for_status()
            return response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise WeatherUpstreamError(f"Open-Meteo request failed: {exc}") from exc


async def get_current_weather(lat: float, lng: float) -> WeatherOut:
    """Return current weather from cache if fresh, otherwise fetch from Open-Meteo."""
    key = _cache_key(lat, lng)
    now = time.monotonic()

    cached_entry = _weather_cache.get(key)
    if cached_entry is not None:
        expires_at, cached_weather = cached_entry
        if now < expires_at:
            return cached_weather.model_copy(update={"cached": True})
        # Expired entry — drop it before refetching.
        _weather_cache.pop(key, None)

    payload = await _fetch_open_meteo(key[0], key[1])
    current = payload.get("current")
    if not isinstance(current, dict):
        raise WeatherUpstreamError("Open-Meteo payload missing 'current' weather block")

    try:
        code = int(current["weather_code"])
        condition, icon = describe_wmo_code(code)
        weather = WeatherOut(
            latitude=key[0],
            longitude=key[1],
            temperature_c=float(current["temperature_2m"]),
            feels_like_c=float(current["apparent_temperature"]),
            humidity_percent=int(round(float(current["relative_humidity_2m"]))),
            wind_speed_kmh=float(current["wind_speed_10m"]),
            weather_code=code,
            condition=condition,
            icon=icon,
            fetched_at=datetime.now(UTC),
            cached=False,
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise WeatherUpstreamError(f"Unexpected Open-Meteo fields: {exc}") from exc

    # Prune expired entries and enforce bounded cache size before inserting.
    if len(_weather_cache) >= MAX_WEATHER_CACHE_ENTRIES:
        expired = [k for k, (exp, _) in _weather_cache.items() if now >= exp]
        for k in expired:
            _weather_cache.pop(k, None)
        if len(_weather_cache) >= MAX_WEATHER_CACHE_ENTRIES:
            oldest_key = next(iter(_weather_cache))
            _weather_cache.pop(oldest_key, None)

    _weather_cache[key] = (now + WEATHER_CACHE_TTL_SECONDS, weather)
    return weather
