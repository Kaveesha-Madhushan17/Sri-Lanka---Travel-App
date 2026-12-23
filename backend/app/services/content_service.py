"""Business logic / data access for places, regions and categories.

Routers stay thin (HTTP concerns only) and call these functions.
"""

from sqlalchemy import any_, func, literal_column, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Category, Place, Region

# Load related rows up-front. Async SQLAlchemy cannot lazy-load on attribute
# access, and selectinload avoids the "N+1 queries" problem (one extra query
# per relation instead of one per row).
_PLACE_RELATIONS = (
    selectinload(Place.region),
    selectinload(Place.categories),
    selectinload(Place.images),
)


def _place_search_vector():
    """Build the exact tsvector expression indexed by `ix_places_search` in migration 0002."""
    space = literal_column("' '")
    document = (
        func.coalesce(Place.name, "")
        .op("||")(space)
        .op("||")(func.coalesce(Place.short_description, ""))
        .op("||")(space)
        .op("||")(func.coalesce(Place.description, ""))
        .op("||")(space)
        .op("||")(func.immutable_array_to_string(Place.tags, space))
    )
    return func.to_tsvector(literal_column("'english'"), document)


async def list_places(
    db: AsyncSession,
    *,
    q: str | None = None,
    category: str | None = None,
    region: str | None = None,
    month: int | None = None,
    limit: int = 20,
    offset: int = 0,
) -> tuple[list[Place], int]:
    base = select(Place).where(Place.is_published.is_(True))

    # 1. Category filter (many-to-many via place_categories).
    # `.any()` generates an EXISTS subquery so a place with multiple categories
    # is never duplicated in the result set or total count.
    if category:
        base = base.where(Place.categories.any(Category.slug == category))

    # 2. Region & Month filters (many-to-one via regions).
    if region:
        base = base.where(Place.region.has(Region.slug == region))
    if month is not None:
        # `month == any_(Region.best_months)` compiles to `:month = ANY(regions.best_months)`.
        base = base.where(Place.region.has(month == any_(Region.best_months)))

    # 3. Full-text search (`q`) on name, short_description, description and tags.
    clean_q = q.strip() if q else ""
    if clean_q:
        search_vec = _place_search_vector()
        ts_query = func.websearch_to_tsquery(literal_column("'english'"), clean_q)
        base = base.where(search_vec.op("@@")(ts_query))
        order_clauses = (func.ts_rank(search_vec, ts_query).desc(), Place.name)
    else:
        order_clauses = (Place.name,)

    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    result = await db.scalars(
        base.options(*_PLACE_RELATIONS).order_by(*order_clauses).limit(limit).offset(offset)
    )
    return list(result), total or 0


async def get_place_by_slug(db: AsyncSession, slug: str) -> Place | None:
    return await db.scalar(
        select(Place)
        .where(Place.slug == slug, Place.is_published.is_(True))
        .options(*_PLACE_RELATIONS)
    )


async def list_regions(db: AsyncSession) -> list[Region]:
    return list(await db.scalars(select(Region).order_by(Region.name)))


async def list_categories(db: AsyncSession) -> list[Category]:
    return list(await db.scalars(select(Category).order_by(Category.name)))
