"""Real async tools called by the LangGraph Multi-Agent Trip Planner:

1. `search_places`         -> Monsoon-aware PostgreSQL place search by month & interests.
2. `get_place_details`     -> Exact entry fees (USD/LKR), duration, tips, coordinates.
3. `get_travel_time`       -> Real Sri Lanka `travel_routes` (train/bus/car) + Haversine fallback.
4. `get_weather`           -> Live Open-Meteo weather (via our 20-min cached weather_service).
5. `search_accommodations` -> Curated real Sri Lanka stays in PostgreSQL + free OpenStreetMap
                              Overpass API fallback for unlisted towns!
"""

import math
from urllib.parse import quote_plus

import httpx
from sqlalchemy import any_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Accommodation, Category, Food, Place, Region, TravelRoute
from app.services import weather_service

# Approximate coordinates for major Sri Lankan hub cities (used for Haversine fallback).
CITY_COORDS: dict[str, tuple[float, float]] = {
    "colombo": (6.9271, 79.8612),
    "negombo": (7.2008, 79.8737),
    "kandy": (7.2906, 80.6337),
    "sigiriya": (7.9570, 80.7603),
    "dambulla": (7.8567, 80.6492),
    "anuradhapura": (8.3114, 80.4037),
    "polonnaruwa": (7.9403, 81.0188),
    "nuwara eliya": (6.9497, 80.7891),
    "ella": (6.8667, 81.0466),
    "galle": (6.0329, 80.2168),
    "mirissa": (5.9483, 80.4716),
    "yala": (6.3729, 81.5016),
    "trincomalee": (8.5874, 81.2152),
    "arugam bay": (6.8400, 81.8350),
    "jaffna": (9.6615, 80.0255),
}

INTEREST_ALIASES: dict[str, str] = {
    "beach": "beach",
    "beaches": "beach",
    "surf": "beach",
    "culture": "culture-heritage",
    "heritage": "culture-heritage",
    "culture-heritage": "culture-heritage",
    "temples": "culture-heritage",
    "history": "culture-heritage",
    "wildlife": "wildlife",
    "safari": "wildlife",
    "elephants": "wildlife",
    "hiking": "hiking",
    "trekking": "hiking",
    "mountains": "hiking",
    "nature": "nature",
    "tea": "nature",
    "city": "city",
    "food": "city",
}

DEFAULT_TIER_PRICE_USD = {"low": 25.0, "medium": 80.0, "luxury": 220.0}


def build_live_price_url(name: str, town: str) -> str:
    query = quote_plus(f"{name} {town} Sri Lanka hotel")
    return f"https://www.google.com/travel/search?q={query}"


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


async def search_places(
    db: AsyncSession,
    *,
    month: int,
    interests: list[str],
    limit: int = 16,
) -> list[dict]:
    """Tool 1: Find published places prioritised by best weather for `month` and user interests."""
    normalized_cats = {
        INTEREST_ALIASES.get(i.strip().lower(), i.strip().lower()) for i in interests if i.strip()
    }

    base = (
        select(Place)
        .where(Place.is_published.is_(True))
        .options(selectinload(Place.region), selectinload(Place.categories))
    )

    # First try places that match BOTH best weather for `month` AND user interests.
    stmt_best = base.where(Place.region.has(month == any_(Region.best_months)))
    if normalized_cats:
        stmt_best = stmt_best.where(Place.categories.any(Category.slug.in_(normalized_cats)))
    best_places = list(await db.scalars(stmt_best.order_by(Place.name).limit(limit)))

    # If fewer than 8 matches (e.g. inter-monsoon October/November), broaden to month-only then all.
    seen_ids = {p.id for p in best_places}
    if len(best_places) < 8:
        more_month = list(
            await db.scalars(
                base.where(Place.region.has(month == any_(Region.best_months)))
                .order_by(Place.name)
                .limit(limit)
            )
        )
        for p in more_month:
            if p.id not in seen_ids and len(best_places) < limit:
                best_places.append(p)
                seen_ids.add(p.id)

    if len(best_places) < 8:
        fallback = list(await db.scalars(base.order_by(Place.name).limit(limit)))
        for p in fallback:
            if p.id not in seen_ids and len(best_places) < limit:
                best_places.append(p)
                seen_ids.add(p.id)

    return [
        {
            "slug": p.slug,
            "name": p.name,
            "region_slug": p.region.slug,
            "region_name": p.region.name,
            "best_in_month": month in p.region.best_months,
            "categories": [c.slug for c in p.categories],
            "short_description": p.short_description,
            "entry_fee_foreign_usd": float(p.entry_fee_foreign_usd)
            if p.entry_fee_foreign_usd is not None
            else 0.0,
            "recommended_duration_hours": float(p.recommended_duration_hours)
            if p.recommended_duration_hours is not None
            else 2.0,
            "best_time_to_visit": p.best_time_to_visit,
            "tips": p.tips[:2],
            "latitude": p.latitude,
            "longitude": p.longitude,
        }
        for p in best_places
    ]


async def get_place_details(db: AsyncSession, slug: str) -> dict | None:
    """Tool 2: Fetch full verified details for a single place slug."""
    place = await db.scalar(
        select(Place)
        .where(Place.slug == slug, Place.is_published.is_(True))
        .options(selectinload(Place.region), selectinload(Place.categories))
    )
    if place is None:
        return None
    return {
        "slug": place.slug,
        "name": place.name,
        "region_slug": place.region.slug,
        "region_name": place.region.name,
        "entry_fee_foreign_usd": float(place.entry_fee_foreign_usd)
        if place.entry_fee_foreign_usd is not None
        else 0.0,
        "entry_fee_local_lkr": place.entry_fee_local_lkr or 0,
        "recommended_duration_hours": float(place.recommended_duration_hours)
        if place.recommended_duration_hours is not None
        else 2.0,
        "best_time_to_visit": place.best_time_to_visit,
        "tips": place.tips,
        "latitude": place.latitude,
        "longitude": place.longitude,
    }


async def get_travel_time(db: AsyncSession, from_city: str, to_city: str) -> dict:
    """Tool 3: Look up real Sri Lanka train/bus/car corridor or estimate via road distance."""
    f_clean, t_clean = from_city.strip(), to_city.strip()
    if f_clean.lower() == t_clean.lower():
        return {
            "from": f_clean,
            "to": t_clean,
            "options": [
                {"mode": "local", "duration_minutes": 20, "approx_cost_lkr": 800, "notes": "Short tuk-tuk hop"}
            ],
            "source": "same_city",
        }

    routes = list(
        await db.scalars(
            select(TravelRoute).where(
                or_(
                    (TravelRoute.from_location.ilike(f_clean))
                    & (TravelRoute.to_location.ilike(t_clean)),
                    (TravelRoute.from_location.ilike(t_clean))
                    & (TravelRoute.to_location.ilike(f_clean)),
                )
            )
        )
    )
    if routes:
        return {
            "from": f_clean,
            "to": t_clean,
            "options": [
                {
                    "mode": r.mode,
                    "duration_minutes": r.duration_minutes,
                    "approx_cost_lkr": r.approx_cost_lkr or 1500,
                    "notes": r.notes,
                }
                for r in routes
            ],
            "source": "travel_routes_db",
        }

    # Haversine road-distance fallback (~1.35x winding factor, ~42 km/h Sri Lanka average)
    c1 = CITY_COORDS.get(f_clean.lower())
    c2 = CITY_COORDS.get(t_clean.lower())
    if c1 and c2:
        road_km = _haversine_km(c1[0], c1[1], c2[0], c2[1]) * 1.35
        car_mins = max(35, int(round((road_km / 42.0) * 60)))
        bus_mins = int(round(car_mins * 1.25))
        return {
            "from": f_clean,
            "to": t_clean,
            "options": [
                {
                    "mode": "car",
                    "duration_minutes": car_mins,
                    "approx_cost_lkr": max(4000, int(round(road_km * 140))),
                    "notes": f"Estimated ~{int(round(road_km))} km road drive.",
                },
                {
                    "mode": "bus",
                    "duration_minutes": bus_mins,
                    "approx_cost_lkr": max(300, int(round(road_km * 8))),
                    "notes": "Public intercity bus estimate.",
                },
            ],
            "source": "haversine_estimate",
        }

    return {
        "from": f_clean,
        "to": t_clean,
        "options": [
            {
                "mode": "car",
                "duration_minutes": 150,
                "approx_cost_lkr": 15000,
                "notes": "Approximate intercity transfer.",
            }
        ],
        "source": "default_estimate",
    }


async def get_weather_for_stop(lat: float, lng: float) -> dict:
    """Tool 4: Live weather via our Phase 3 cached Open-Meteo service."""
    try:
        w = await weather_service.get_current_weather(lat, lng)
        return {
            "available": True,
            "temperature_c": w.temperature_c,
            "condition": w.condition,
            "humidity_percent": w.humidity_percent,
            "wind_speed_kmh": w.wind_speed_kmh,
            "rain_risk": w.weather_code >= 51,
            "cached": w.cached,
        }
    except weather_service.WeatherUpstreamError:
        return {"available": False, "condition": "Unavailable", "rain_risk": False}


async def _overpass_fallback_stays(
    town: str,
    lat: float,
    lng: float,
    budget_tier: str,
    limit: int = 3,
) -> list[dict]:
    """Free OpenStreetMap Overpass API fallback when a town has no curated DB stays."""
    query = (
        f"[out:json][timeout:6];"
        f'(node["tourism"~"hotel|guest_house|hostel"](around:6000,{lat},{lng}););'
        f"out body {limit};"
    )
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            res = await client.post(
                "https://overpass-api.de/api/interpreter",
                data={"data": query},
                headers={"User-Agent": "TourSriApp/0.1 (Sri Lanka Travel Planner)"},
            )
            if res.status_code != 200:
                return []
            elements = res.json().get("elements", [])
    except (httpx.HTTPError, ValueError):
        return []

    stays: list[dict] = []
    for el in elements:
        tags = el.get("tags") or {}
        name = tags.get("name")
        if not name:
            continue
        stay_type = str(tags.get("tourism", "guesthouse")).replace("_", "-")
        stays.append(
            {
                "name": name,
                "town": town,
                "stay_type": stay_type,
                "budget_tier": budget_tier,
                "price_per_night_usd": DEFAULT_TIER_PRICE_USD.get(budget_tier, 80.0),
                "source": "openstreetmap",
                "latitude": float(el.get("lat", lat)),
                "longitude": float(el.get("lon", lng)),
                "check_live_prices_url": build_live_price_url(name, town),
            }
        )
    return stays


async def search_accommodations(
    db: AsyncSession,
    *,
    region_slugs: list[str],
    budget_tier: str,
    fallback_town: tuple[str, float, float] | None = None,
) -> list[dict]:
    """Tool 5: Find curated Sri Lanka stays by region + budget tier (with Overpass API fallback)."""
    stmt = (
        select(Accommodation)
        .where(Accommodation.is_published.is_(True), Accommodation.budget_tier == budget_tier)
        .options(selectinload(Accommodation.region))
    )
    if region_slugs:
        stmt = stmt.where(Accommodation.region.has(Region.slug.in_(region_slugs)))
    stays = list(await db.scalars(stmt.order_by(Accommodation.town, Accommodation.name)))

    # If no exact match, return all published stays for that budget tier across Sri Lanka
    if not stays:
        stays = list(
            await db.scalars(
                select(Accommodation)
                .where(
                    Accommodation.is_published.is_(True),
                    Accommodation.budget_tier == budget_tier,
                )
                .options(selectinload(Accommodation.region))
                .order_by(Accommodation.town)
            )
        )

    if stays:
        return [
            {
                "slug": s.slug,
                "name": s.name,
                "region_slug": s.region.slug,
                "region_name": s.region.name,
                "town": s.town,
                "stay_type": s.stay_type,
                "budget_tier": s.budget_tier,
                "price_per_night_usd": float(s.price_per_night_usd),
                "highlights": s.highlights[:2],
                "source": "tour_sri_db",
                "latitude": s.latitude,
                "longitude": s.longitude,
                "check_live_prices_url": build_live_price_url(s.name, s.town),
            }
            for s in stays
        ]

    if fallback_town:
        town, lat, lng = fallback_town
        return await _overpass_fallback_stays(town, lat, lng, budget_tier)
    return []


async def list_sample_foods(db: AsyncSession, limit: int = 8) -> list[str]:
    foods = list(await db.scalars(select(Food).order_by(Food.name).limit(limit)))
    return [f"{f.name} (spice {f.spice_level}/5)" for f in foods]
