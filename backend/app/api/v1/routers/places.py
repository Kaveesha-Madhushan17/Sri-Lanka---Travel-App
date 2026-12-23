"""Places endpoints with full-text search and category/region/month filters."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.schemas import PlaceDetail, PlaceList
from app.services import content_service

router = APIRouter(prefix="/places", tags=["places"])


@router.get("", response_model=PlaceList)
async def list_places(
    q: str | None = Query(
        None,
        description="Full-text search query across name, descriptions and tags",
    ),
    category: str | None = Query(None, description="Filter by category slug (e.g. beach)"),
    region: str | None = Query(None, description="Filter by region slug (e.g. east-coast)"),
    month: int | None = Query(
        None,
        ge=1,
        le=12,
        description="Filter by travel month (1–12) using region best_months",
    ),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> PlaceList:
    items, total = await content_service.list_places(
        db,
        q=q,
        category=category,
        region=region,
        month=month,
        limit=limit,
        offset=offset,
    )
    return PlaceList(items=items, total=total, limit=limit, offset=offset)


@router.get("/{slug}", response_model=PlaceDetail)
async def get_place(slug: str, db: AsyncSession = Depends(get_db)):
    place = await content_service.get_place_by_slug(db, slug)
    if place is None:
        raise HTTPException(status_code=404, detail="Place not found")
    return place
