"""Pydantic schemas for accommodations, multi-agent trip planning, and saved itineraries."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.content import ORMModel, RegionBrief

BudgetTier = Literal["low", "medium", "luxury"]


class AccommodationOut(ORMModel):
    id: int
    name: str
    slug: str
    town: str
    stay_type: str
    budget_tier: str
    price_per_night_usd: float
    description: str
    highlights: list[str]
    latitude: float
    longitude: float
    region: RegionBrief


class TripPlanRequest(BaseModel):
    days: int = Field(ge=1, le=14, description="Trip length in days (1–14)")
    interests: list[str] = Field(
        default_factory=lambda: ["nature", "culture-heritage"],
        min_length=1,
        description="Category slugs or interest keywords (e.g. beach, nature, wildlife, hiking)",
    )
    budget: BudgetTier = "medium"
    start_city: str = Field(default="Colombo", min_length=2, max_length=80)
    month: int = Field(ge=1, le=12, description="Travel month (1–12)")


class DayActivity(BaseModel):
    time_of_day: str  # Morning | Afternoon | Evening
    place_slug: str | None = None
    place_name: str
    summary: str
    entry_fee_usd: float = 0.0
    duration_hours: float = 2.0
    latitude: float | None = None
    longitude: float | None = None


class DayStay(BaseModel):
    name: str
    town: str
    stay_type: str
    budget_tier: str
    price_per_night_usd: float
    source: str = "tour_sri_db"  # tour_sri_db | openstreetmap
    latitude: float | None = None
    longitude: float | None = None
    check_live_prices_url: str

    @field_validator("check_live_prices_url")
    @classmethod
    def validate_http_url(cls, value: str) -> str:
        clean = value.strip()
        if not (clean.startswith("https://") or clean.startswith("http://")):
            raise ValueError("check_live_prices_url must be an http:// or https:// URL")
        return clean


class ItineraryDay(BaseModel):
    day: int
    title: str
    base_town: str
    region_name: str
    travel_note: str = ""
    travel_minutes: int = 0
    travel_cost_lkr: int = 0
    activities: list[DayActivity]
    stay: DayStay | None = None
    food_suggestion: str = ""
    culture_tip: str = ""
    rainy_day_backup: str = ""


class BudgetBreakdown(BaseModel):
    budget_tier: BudgetTier
    exchange_rate_lkr_per_usd: int = 300
    accommodation_usd: float
    entry_fees_usd: float
    transport_usd: float
    meals_and_misc_usd: float
    total_usd: float
    total_lkr: int
    nights: int
    notes: str


class AgentTraceStep(BaseModel):
    agent: str
    action: str
    summary: str
    tools_called: list[str] = Field(default_factory=list)


class TripPlanResponse(BaseModel):
    title: str
    summary: str
    days: int
    month: int
    start_city: str
    budget: BudgetTier
    season_summary: str
    weather_alerts: list[str]
    itinerary: list[ItineraryDay]
    budget_breakdown: BudgetBreakdown
    agent_trace: list[AgentTraceStep]
    revisions: int = 0


class SaveItineraryIn(BaseModel):
    title: str = Field(min_length=2, max_length=250)
    preferences: TripPlanRequest
    plan: TripPlanResponse


class SavedItineraryOut(ORMModel):
    id: int
    title: str
    days: int
    preferences: dict
    data: dict
    share_token: str
    created_at: datetime


class UpdateItineraryIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=250)
    plan: TripPlanResponse


class SharedItineraryOut(BaseModel):
    title: str
    days: int
    share_token: str
    created_at: datetime
    owner_name: str
    plan: TripPlanResponse


class ReplanDayRequest(BaseModel):
    plan: TripPlanResponse
    day_number: int = Field(ge=1, le=14, description="1-based day number inside the plan to re-plan")
    reason: str = Field(
        default="Rain expected — switch to sheltered or indoor cultural experiences",
        min_length=3,
        max_length=300,
    )


class DayWeatherAlert(BaseModel):
    day: int
    base_town: str
    region_name: str
    available: bool
    temperature_c: float | None = None
    condition: str | None = None
    rain_risk: bool = False
    alert_message: str
    recommended_action: str | None = None


class ItineraryWeatherCheckOut(BaseModel):
    itinerary_id: int
    checked_days: int
    rain_alert_count: int
    days: list[DayWeatherAlert]
