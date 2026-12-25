"""Build embeddings for all Tour Sri content and upsert into pgvector and/or Pinecone.

Usage:
  docker compose exec backend python scripts/embed.py                 # uses VECTOR_STORE from .env
  docker compose exec backend python scripts/embed.py --store pgvector
  docker compose exec backend python scripts/embed.py --store pinecone
  docker compose exec backend python scripts/embed.py --store both    # indexes BOTH stores!
"""

import argparse
import asyncio
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.embeddings import embed_documents
from app.ai.vector_store import ChunkRecord, get_vector_store
from app.core.config import settings
from app.db.session import SessionLocal, engine
from app.models import Article, Food, Place, TravelRoute

MONTH_NAMES = {
    1: "January",
    2: "February",
    3: "March",
    4: "April",
    5: "May",
    6: "June",
    7: "July",
    8: "August",
    9: "September",
    10: "October",
    11: "November",
    12: "December",
}


@dataclass
class RawChunk:
    chunk_key: str
    source_type: str
    source_id: int
    title: str
    url: str
    content: str


async def collect_chunks(db: AsyncSession) -> list[RawChunk]:
    """Turn places, articles, foods, and travel routes into clean RAG text chunks."""
    chunks: list[RawChunk] = []

    # 1. Published Places
    places = list(
        await db.scalars(
            select(Place)
            .where(Place.is_published.is_(True))
            .options(selectinload(Place.region), selectinload(Place.categories))
            .order_by(Place.name)
        )
    )
    for p in places:
        cats = ", ".join(c.name for c in p.categories)
        months = ", ".join(MONTH_NAMES[m] for m in p.region.best_months if m in MONTH_NAMES)
        fee_foreign = (
            f"${p.entry_fee_foreign_usd} USD"
            if p.entry_fee_foreign_usd is not None
            else "Free / check locally"
        )
        fee_local = (
            f"LKR {p.entry_fee_local_lkr}"
            if p.entry_fee_local_lkr is not None
            else "Free / check locally"
        )
        tips_text = "; ".join(p.tips) if p.tips else "None listed"
        tags_text = ", ".join(p.tags) if p.tags else ""
        content = (
            f"Destination: {p.name}\n"
            f"Region: {p.region.name} ({p.region.province} Province). Best months for region: {months}.\n"
            f"Categories: {cats}\n"
            f"Summary: {p.short_description}\n"
            f"Details: {p.description}\n"
            f"Entry fee: Foreign {fee_foreign}, Local {fee_local}.\n"
            f"Best time to visit: {p.best_time_to_visit}. "
            f"Recommended duration: {p.recommended_duration_hours or 'Flexible'} hours.\n"
            f"Practical tips: {tips_text}\n"
            f"Tags: {tags_text}"
        )
        chunks.append(
            RawChunk(
                chunk_key=f"place:{p.slug}:0",
                source_type="place",
                source_id=p.id,
                title=p.name,
                url=f"/destinations/{p.slug}",
                content=content,
            )
        )

    # 2. Articles (culture, essentials, getting-around)
    articles = list(await db.scalars(select(Article).order_by(Article.id)))
    for a in articles:
        section_path = {
            "culture": "/culture",
            "essentials": "/essentials",
            "getting-around": "/getting-around",
        }.get(a.section, "/essentials")
        chunks.append(
            RawChunk(
                chunk_key=f"article:{a.slug}:0",
                source_type="article",
                source_id=a.id,
                title=a.title,
                url=f"{section_path}#{a.slug}",
                content=f"Guide ({a.section}): {a.title}\n{a.content}",
            )
        )

    # 3. Foods
    foods = list(await db.scalars(select(Food).order_by(Food.name)))
    for f in foods:
        chunks.append(
            RawChunk(
                chunk_key=f"food:{f.slug}:0",
                source_type="food",
                source_id=f.id,
                title=f.name,
                url="/food",
                content=(
                    f"Sri Lankan Food: {f.name}\n"
                    f"Spice level: {f.spice_level}/5.\n"
                    f"Description: {f.description}\n"
                    f"Where to try: {f.where_to_try}"
                ),
            )
        )

    # 4. Travel routes (grouped by origin-destination corridor so comparisons stay together)
    routes = list(
        await db.scalars(
            select(TravelRoute).order_by(
                TravelRoute.from_location, TravelRoute.to_location, TravelRoute.mode
            )
        )
    )
    corridors: dict[tuple[str, str], list[TravelRoute]] = {}
    for r in routes:
        corridors.setdefault((r.from_location, r.to_location), []).append(r)

    for (origin, dest), items in corridors.items():
        lines = [f"Travel Route: {origin} to {dest}"]
        for r in items:
            cost = f"approx LKR {r.approx_cost_lkr}" if r.approx_cost_lkr else "cost varies"
            lines.append(
                f"- By {r.mode}: ~{r.duration_minutes} minutes, {cost}. {r.notes}"
            )
        slug_key = f"{origin.lower()}-{dest.lower()}".replace(" ", "-")
        chunks.append(
            RawChunk(
                chunk_key=f"route:{slug_key}:0",
                source_type="route",
                source_id=items[0].id,
                title=f"{origin} to {dest} Transport",
                url="/getting-around",
                content="\n".join(lines),
            )
        )

    return chunks


async def run_embed(target_store: str) -> None:
    async with SessionLocal() as db:
        raw_chunks = await collect_chunks(db)
        print(f"Collected {len(raw_chunks)} knowledge chunks from PostgreSQL.")

        targets = ["pgvector", "pinecone"] if target_store == "both" else [target_store]
        vectors_by_dim: dict[int, list[list[float]]] = {}

        for store_name in targets:
            store = get_vector_store(store_name)
            if await store.uses_integrated_embeddings():
                print(f"Uploading {len(raw_chunks)} documents to {store.name} (server-side integrated embeddings)...")
                records = [
                    ChunkRecord(
                        chunk_key=c.chunk_key,
                        source_type=c.source_type,
                        source_id=c.source_id,
                        title=c.title,
                        url=c.url,
                        content=c.content,
                        embedding=[],
                    )
                    for c in raw_chunks
                ]
                count = await store.upsert(records, db=db)
                print(f"Upserted {count} documents into {store.name}.")
                continue

            dims = await store.get_dimensions()
            if dims not in vectors_by_dim:
                print(f"Generating {dims}-dimensional embeddings via {settings.gemini_embedding_model}...")
                vectors_by_dim[dims] = await embed_documents(
                    [c.content for c in raw_chunks],
                    dimensions=dims,
                )
            records = [
                ChunkRecord(
                    chunk_key=c.chunk_key,
                    source_type=c.source_type,
                    source_id=c.source_id,
                    title=c.title,
                    url=c.url,
                    content=c.content,
                    embedding=vec,
                )
                for c, vec in zip(raw_chunks, vectors_by_dim[dims], strict=True)
            ]
            count = await store.upsert(records, db=db)
            print(f"Upserted {count} embedded chunks ({dims}-d) into {store.name}.")

    await engine.dispose()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Embed Tour Sri knowledge into vector store(s).")
    parser.add_argument(
        "--store",
        choices=["pgvector", "pinecone", "both"],
        default=settings.vector_store,
        help="Target vector store (defaults to VECTOR_STORE in .env).",
    )
    args = parser.parse_args()
    asyncio.run(run_embed(args.store))
