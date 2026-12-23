"""Data access for Phase 3 practical content: foods, articles, and travel routes."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Article, Food, TravelRoute


async def list_foods(db: AsyncSession) -> list[Food]:
    result = await db.scalars(
        select(Food).options(selectinload(Food.images)).order_by(Food.name)
    )
    return list(result)


async def list_articles(db: AsyncSession, section: str | None = None) -> list[Article]:
    stmt = select(Article).options(selectinload(Article.images))
    if section:
        stmt = stmt.where(Article.section == section)
    result = await db.scalars(stmt.order_by(Article.section, Article.id))
    return list(result)


async def get_article_by_slug(db: AsyncSession, slug: str) -> Article | None:
    return await db.scalar(
        select(Article).options(selectinload(Article.images)).where(Article.slug == slug)
    )


async def list_routes(
    db: AsyncSession,
    *,
    mode: str | None = None,
    from_location: str | None = None,
    to_location: str | None = None,
) -> list[TravelRoute]:
    stmt = select(TravelRoute)
    if mode:
        stmt = stmt.where(TravelRoute.mode == mode)
    if from_location:
        stmt = stmt.where(TravelRoute.from_location.ilike(from_location.strip()))
    if to_location:
        stmt = stmt.where(TravelRoute.to_location.ilike(to_location.strip()))
    result = await db.scalars(
        stmt.order_by(TravelRoute.from_location, TravelRoute.to_location, TravelRoute.mode)
    )
    return list(result)
