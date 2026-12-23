"""Pydantic schemas for foods, articles, travel routes, and live weather."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.content import ORMModel

ArticleSection = Literal["culture", "essentials", "getting-around"]
TransportMode = Literal["train", "bus", "tuk", "car"]


class FoodOut(ORMModel):
    id: int
    name: str
    slug: str
    description: str
    spice_level: int
    where_to_try: str
    cover_image_url: str | None


class TravelRouteOut(ORMModel):
    id: int
    from_location: str
    to_location: str
    mode: str
    duration_minutes: int
    approx_cost_lkr: int | None
    notes: str


class ArticleOut(ORMModel):
    id: int
    title: str
    slug: str
    section: str
    content: str
    updated_at: datetime
    cover_image_url: str | None


class WeatherOut(BaseModel):
    """Current weather returned by GET /api/v1/weather (proxied from Open-Meteo)."""

    latitude: float
    longitude: float
    temperature_c: float
    feels_like_c: float
    humidity_percent: int
    wind_speed_kmh: float
    weather_code: int
    condition: str
    icon: str
    fetched_at: datetime
    cached: bool
