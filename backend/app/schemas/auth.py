"""Pydantic schemas for authentication, users, favourites, and admin CRUD."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

from app.schemas.content import ORMModel
from app.schemas.practical import ArticleSection, TransportMode


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(min_length=2, max_length=120)
    country: str | None = Field(default=None, max_length=100)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(ORMModel):
    id: int
    email: str
    display_name: str
    country: str | None
    role: str
    created_at: datetime


class AuthConfigOut(BaseModel):
    google_oauth_enabled: bool
    cloudinary_enabled: bool


# --- Admin CRUD input schemas ---


class PlaceCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    slug: str = Field(min_length=2, max_length=200, pattern=r"^[a-z0-9-]+$")
    region_id: int
    category_ids: list[int] = Field(default_factory=list)
    short_description: str = Field(min_length=5, max_length=300)
    description: str = Field(min_length=10)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    entry_fee_foreign_usd: float | None = Field(default=None, ge=0)
    entry_fee_local_lkr: int | None = Field(default=None, ge=0)
    best_time_to_visit: str = Field(min_length=2, max_length=200)
    recommended_duration_hours: float | None = Field(default=None, gt=0)
    tips: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    is_published: bool = True


class PlaceUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    region_id: int | None = None
    category_ids: list[int] | None = None
    short_description: str | None = Field(default=None, min_length=5, max_length=300)
    description: str | None = Field(default=None, min_length=10)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    entry_fee_foreign_usd: float | None = Field(default=None, ge=0)
    entry_fee_local_lkr: int | None = Field(default=None, ge=0)
    best_time_to_visit: str | None = Field(default=None, min_length=2, max_length=200)
    recommended_duration_hours: float | None = Field(default=None, gt=0)
    tips: list[str] | None = None
    tags: list[str] | None = None
    is_published: bool | None = None


class AdminPlaceOut(ORMModel):
    id: int
    name: str
    slug: str
    region_id: int
    short_description: str
    description: str
    latitude: float
    longitude: float
    entry_fee_foreign_usd: float | None
    entry_fee_local_lkr: int | None
    best_time_to_visit: str
    recommended_duration_hours: float | None
    tips: list[str]
    tags: list[str]
    is_published: bool
    cover_image_url: str | None


class FoodCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    slug: str = Field(min_length=2, max_length=150, pattern=r"^[a-z0-9-]+$")
    description: str = Field(min_length=5)
    spice_level: int = Field(ge=1, le=5)
    where_to_try: str = Field(min_length=2, max_length=300)


class FoodUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    description: str | None = Field(default=None, min_length=5)
    spice_level: int | None = Field(default=None, ge=1, le=5)
    where_to_try: str | None = Field(default=None, min_length=2, max_length=300)


class ArticleCreateIn(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    slug: str = Field(min_length=2, max_length=200, pattern=r"^[a-z0-9-]+$")
    section: ArticleSection
    content: str = Field(min_length=10)


class ArticleUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    section: ArticleSection | None = None
    content: str | None = Field(default=None, min_length=10)


class RouteCreateIn(BaseModel):
    from_location: str = Field(min_length=2, max_length=120)
    to_location: str = Field(min_length=2, max_length=120)
    mode: TransportMode
    duration_minutes: int = Field(gt=0)
    approx_cost_lkr: int | None = Field(default=None, ge=0)
    notes: str = ""


class RouteUpdateIn(BaseModel):
    from_location: str | None = Field(default=None, min_length=2, max_length=120)
    to_location: str | None = Field(default=None, min_length=2, max_length=120)
    mode: TransportMode | None = None
    duration_minutes: int | None = Field(default=None, gt=0)
    approx_cost_lkr: int | None = Field(default=None, ge=0)
    notes: str | None = None


ImageOwnerType = Literal["place", "food", "article"]


class UploadedImageOut(ORMModel):
    id: int
    owner_type: str
    owner_id: int
    cloudinary_public_id: str | None
    url: str
    alt_text: str
    sort_order: int
