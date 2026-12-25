"""Pydantic schemas for Sprint B — AI Photo Lens (Gemini Multimodal Vision)."""

from typing import Literal

from pydantic import BaseModel, Field

LensMode = Literal["auto", "landmark", "food", "signboard", "wildlife"]
LensCategory = Literal["landmark", "food", "signboard", "wildlife", "culture", "nature", "other"]
LensConfidence = Literal["high", "medium", "low"]


class MatchedPlaceInfo(BaseModel):
    slug: str
    name: str
    region_name: str
    entry_fee_foreign_usd: float | None = None
    entry_fee_local_lkr: int | None = None
    best_time_to_visit: str
    recommended_duration_hours: float | None = None
    cover_image_url: str | None = None
    url: str


class MatchedFoodInfo(BaseModel):
    slug: str
    name: str
    spice_level: int
    where_to_try: str
    cover_image_url: str | None = None
    url: str


class LensAnalysisOut(BaseModel):
    is_sri_lanka_related: bool
    category: LensCategory
    title: str
    sinhala_name: str | None = None
    confidence: LensConfidence
    summary: str
    cultural_context: str
    practical_tips: list[str] = Field(default_factory=list)
    translated_text: str | None = None
    matched_place: MatchedPlaceInfo | None = None
    matched_food: MatchedFoodInfo | None = None
    model: str


class LensStatusOut(BaseModel):
    ai_configured: bool
    model: str
    max_file_mb: int
    supported_types: list[str]
