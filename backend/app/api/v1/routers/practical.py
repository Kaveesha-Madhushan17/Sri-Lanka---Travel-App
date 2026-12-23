"""Endpoints for foods, practical articles, and Sri Lanka travel routes."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.schemas import ArticleOut, ArticleSection, FoodOut, TransportMode, TravelRouteOut
from app.services import practical_service

router = APIRouter()


@router.get("/foods", response_model=list[FoodOut], tags=["foods"])
async def list_foods(db: AsyncSession = Depends(get_db)):
    return await practical_service.list_foods(db)


@router.get("/articles", response_model=list[ArticleOut], tags=["articles"])
async def list_articles(
    section: ArticleSection | None = Query(
        None,
        description="Filter by section: culture, essentials, or getting-around",
    ),
    db: AsyncSession = Depends(get_db),
):
    return await practical_service.list_articles(db, section=section)


@router.get("/articles/{slug}", response_model=ArticleOut, tags=["articles"])
async def get_article(slug: str, db: AsyncSession = Depends(get_db)):
    article = await practical_service.get_article_by_slug(db, slug)
    if article is None:
        raise HTTPException(status_code=404, detail="Article not found")
    return article


@router.get("/routes", response_model=list[TravelRouteOut], tags=["routes"])
async def list_routes(
    mode: TransportMode | None = Query(
        None,
        description="Filter by transport mode: train, bus, tuk, or car",
    ),
    from_location: str | None = Query(None, description="Origin city, e.g. Colombo"),
    to_location: str | None = Query(None, description="Destination city, e.g. Kandy"),
    db: AsyncSession = Depends(get_db),
):
    return await practical_service.list_routes(
        db,
        mode=mode,
        from_location=from_location,
        to_location=to_location,
    )
