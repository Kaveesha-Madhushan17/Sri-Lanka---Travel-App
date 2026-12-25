"""Load seed data from seed_data/*.json into the database.

Run:  docker compose exec backend python scripts/seed.py

Idempotent = safe to run many times. Rows are matched by `slug` (or by
`(from_location, to_location, mode)` for travel_routes): existing rows are
updated, new ones inserted ("upsert"), never duplicated.

Items may include a "TODO: verify" list naming fields whose values (fees,
times, fares) are uncertain and must be checked by hand (PLAN.md rule 6).
"""

import asyncio
import json
from pathlib import Path
from urllib.parse import quote

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import SessionLocal, engine
from app.models import (
    Accommodation,
    Article,
    Category,
    Food,
    Image,
    Place,
    Region,
    TravelRoute,
    place_categories,
)

SEED_DIR = Path(__file__).resolve().parent.parent / "seed_data"
VERIFY_KEY = "TODO: verify"


def load(name: str) -> list[dict]:
    return json.loads((SEED_DIR / name).read_text(encoding="utf-8"))


async def upsert(db: AsyncSession, model, rows: list[dict]) -> dict[str, int]:
    """INSERT ... ON CONFLICT (slug) DO UPDATE, then return {slug: id}."""
    for row in rows:
        stmt = insert(model).values(**row)
        update_cols = {k: stmt.excluded[k] for k in row if k != "slug"}
        await db.execute(stmt.on_conflict_do_update(index_elements=["slug"], set_=update_cols))
    result = await db.execute(select(model.slug, model.id))
    return dict(result.all())


async def upsert_routes(db: AsyncSession, rows: list[dict]) -> int:
    """Idempotent upsert for travel_routes using the (from_location, to_location, mode) key."""
    key_cols = ("from_location", "to_location", "mode")
    for row in rows:
        stmt = insert(TravelRoute).values(**row)
        update_cols = {k: stmt.excluded[k] for k in row if k not in key_cols}
        await db.execute(
            stmt.on_conflict_do_update(constraint="uq_travel_routes_route", set_=update_cols)
        )
    return len(rows)


def placeholder_image(name: str, bg: str = "1f6f4a") -> str:
    # Real photos replace these in Phase 4 (Cloudinary upload via Admin panel).
    # Using .png ensures reliable rendering across all browsers.
    return f"https://placehold.co/800x500/{bg}/ffffff.png?text={quote(name)}"


async def seed_db(db: AsyncSession) -> dict[str, int | list[str]]:
    """Populate all content tables from seed_data/*.json using idempotent upserts."""
    region_ids = await upsert(db, Region, load("regions.json"))
    category_ids = await upsert(db, Category, load("categories.json"))
    places_raw = load("places.json")

    to_verify: list[str] = []

    # 1. Places (+ categories + placeholder image)
    for raw in places_raw:
        data = dict(raw)
        category_slugs = data.pop("categories")
        verify_fields = data.pop(VERIFY_KEY, [])
        data["region_id"] = region_ids[data.pop("region")]

        place_ids = await upsert(db, Place, [data])
        place_id = place_ids[data["slug"]]

        await db.execute(delete(place_categories).where(place_categories.c.place_id == place_id))
        await db.execute(
            insert(place_categories),
            [{"place_id": place_id, "category_id": category_ids[c]} for c in category_slugs],
        )
        await db.execute(delete(Image).where(Image.owner_type == "place", Image.owner_id == place_id))
        db.add(
            Image(
                owner_type="place",
                owner_id=place_id,
                url=placeholder_image(data["name"]),
                alt_text=data["name"],
                sort_order=0,
            )
        )
        if verify_fields:
            to_verify.append(f"  place/{data['slug']}: {', '.join(verify_fields)}")

    # 2. Foods (+ placeholder image via polymorphic images table)
    foods_raw = load("foods.json")
    for raw in foods_raw:
        data = dict(raw)
        verify_fields = data.pop(VERIFY_KEY, [])
        food_ids = await upsert(db, Food, [data])
        food_id = food_ids[data["slug"]]
        await db.execute(delete(Image).where(Image.owner_type == "food", Image.owner_id == food_id))
        db.add(
            Image(
                owner_type="food",
                owner_id=food_id,
                url=placeholder_image(data["name"], bg="b45309"),
                alt_text=data["name"],
                sort_order=0,
            )
        )
        if verify_fields:
            to_verify.append(f"  food/{data['slug']}: {', '.join(verify_fields)}")

    # 3. Articles (culture, essentials, getting-around) + placeholder images
    article_colors = {
        "culture": "92400e",
        "essentials": "1d4ed8",
        "getting-around": "0f766e",
    }
    articles_raw = load("articles.json")
    clean_articles = []
    for raw in articles_raw:
        data = dict(raw)
        verify_fields = data.pop(VERIFY_KEY, [])
        clean_articles.append(data)
        if verify_fields:
            to_verify.append(f"  article/{data['slug']}: {', '.join(verify_fields)}")
    article_ids = await upsert(db, Article, clean_articles)
    for data in clean_articles:
        article_id = article_ids[data["slug"]]
        bg = article_colors.get(data["section"], "1f6f4a")
        await db.execute(
            delete(Image).where(Image.owner_type == "article", Image.owner_id == article_id)
        )
        db.add(
            Image(
                owner_type="article",
                owner_id=article_id,
                url=placeholder_image(data["title"], bg=bg),
                alt_text=data["title"],
                sort_order=0,
            )
        )

    # 4. Travel routes
    routes_raw = load("travel_routes.json")
    clean_routes = []
    for raw in routes_raw:
        data = dict(raw)
        verify_fields = data.pop(VERIFY_KEY, [])
        clean_routes.append(data)
        if verify_fields:
            route_label = f"{data['from_location']}-{data['to_location']} ({data['mode']})"
            to_verify.append(f"  route/{route_label}: {', '.join(verify_fields)}")
    n_routes = await upsert_routes(db, clean_routes)

    # 5. Accommodations (Phase 6 real Sri Lanka stays across 6 regions x 3 budget tiers)
    stays_raw = load("accommodations.json")
    clean_stays = []
    for raw in stays_raw:
        data = dict(raw)
        data.pop(VERIFY_KEY, None)
        data["region_id"] = region_ids[data.pop("region")]
        clean_stays.append(data)
    await upsert(db, Accommodation, clean_stays)

    await db.commit()  # one transaction: all or nothing
    return {
        "regions": len(region_ids),
        "categories": len(category_ids),
        "places": len(places_raw),
        "foods": len(foods_raw),
        "articles": len(clean_articles),
        "routes": n_routes,
        "accommodations": len(clean_stays),
        "to_verify": to_verify,
    }


async def seed() -> None:
    async with SessionLocal() as db:
        summary = await seed_db(db)

    await engine.dispose()
    print(
        f"Seeded {summary['regions']} regions, {summary['categories']} categories, "
        f"{summary['places']} places, {summary['foods']} foods, "
        f"{summary['articles']} articles, {summary['routes']} routes, "
        f"{summary['accommodations']} accommodations."
    )
    to_verify = summary["to_verify"]
    if to_verify:
        print(f"{VERIFY_KEY} (check these values by hand):")
        print("\n".join(to_verify))


if __name__ == "__main__":
    asyncio.run(seed())
