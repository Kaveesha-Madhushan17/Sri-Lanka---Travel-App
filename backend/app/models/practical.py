"""Practical travel content tables: foods, travel_routes, and articles.

See PLAN.md section 7 for the full database design.
"""

from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.content import Image


class Food(Base):
    __tablename__ = "foods"
    __table_args__ = (
        CheckConstraint("spice_level >= 1 AND spice_level <= 5", name="ck_foods_spice_level"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(150))
    slug: Mapped[str] = mapped_column(String(150), unique=True, index=True)
    description: Mapped[str] = mapped_column(Text)
    spice_level: Mapped[int] = mapped_column(Integer)  # 1 (mild) to 5 (very spicy)
    where_to_try: Mapped[str] = mapped_column(String(300))

    # Reuses the polymorphic `images` table from Phase 1 with owner_type='food'.
    images: Mapped[list[Image]] = relationship(
        primaryjoin="and_(Image.owner_type == 'food', foreign(Image.owner_id) == Food.id)",
        order_by="Image.sort_order",
        viewonly=True,
    )

    @property
    def cover_image_url(self) -> str | None:
        return self.images[0].url if self.images else None


class TravelRoute(Base):
    __tablename__ = "travel_routes"
    __table_args__ = (
        # Ensures one canonical entry per (origin, destination, mode) so seed.py is idempotent.
        UniqueConstraint("from_location", "to_location", "mode", name="uq_travel_routes_route"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    from_location: Mapped[str] = mapped_column(String(120), index=True)
    to_location: Mapped[str] = mapped_column(String(120), index=True)
    mode: Mapped[str] = mapped_column(String(20), index=True)  # train | bus | tuk | car
    duration_minutes: Mapped[int] = mapped_column(Integer)
    approx_cost_lkr: Mapped[int | None] = mapped_column(Integer)
    notes: Mapped[str] = mapped_column(Text, default="")


class Article(Base):
    __tablename__ = "articles"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    slug: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    # One of: "culture" | "essentials" | "getting-around"
    section: Mapped[str] = mapped_column(String(40), index=True)
    content: Mapped[str] = mapped_column(Text)  # Markdown body
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    # Reuses the polymorphic `images` table with owner_type='article'.
    images: Mapped[list[Image]] = relationship(
        primaryjoin="and_(Image.owner_type == 'article', foreign(Image.owner_id) == Article.id)",
        order_by="Image.sort_order",
        viewonly=True,
    )

    @property
    def cover_image_url(self) -> str | None:
        return self.images[0].url if self.images else None
