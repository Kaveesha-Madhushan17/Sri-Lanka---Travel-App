"""User favourites endpoints (always strictly scoped to current_user.id)."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import Favourite, Place, User
from app.schemas import PlaceSummary

router = APIRouter(prefix="/favourites", tags=["favourites"])


@router.get("", response_model=list[PlaceSummary])
async def list_favourites(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Place)
        .join(Favourite, Favourite.place_id == Place.id)
        .where(Favourite.user_id == current_user.id, Place.is_published.is_(True))
        .options(
            selectinload(Place.region),
            selectinload(Place.categories),
            selectinload(Place.images),
        )
        .order_by(Favourite.created_at.desc())
    )
    return list(await db.scalars(stmt))


@router.post("/{place_id}", status_code=201)
async def add_favourite(
    place_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, int | str]:
    place = await db.scalar(
        select(Place).where(Place.id == place_id, Place.is_published.is_(True))
    )
    if place is None:
        raise HTTPException(status_code=404, detail="Place not found")

    stmt = (
        insert(Favourite)
        .values(user_id=current_user.id, place_id=place_id)
        .on_conflict_do_nothing(index_elements=["user_id", "place_id"])
    )
    await db.execute(stmt)
    await db.commit()
    return {"status": "saved", "place_id": place_id}


@router.delete("/{place_id}")
async def remove_favourite(
    place_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, int | str]:
    await db.execute(
        delete(Favourite).where(
            Favourite.user_id == current_user.id,
            Favourite.place_id == place_id,
        )
    )
    await db.commit()
    return {"status": "removed", "place_id": place_id}
