"""Swappable VectorStore abstraction supporting BOTH `pgvector` and `Pinecone`.

Switch seamlessly via `.env`:
  VECTOR_STORE=pgvector   -> Built-in PostgreSQL pgvector (HNSW cosine index)
  VECTOR_STORE=pinecone   -> Pinecone managed cloud vector DB (REST API)

Both backends implement the exact same `upsert()` and `search()` interface,
keeping the RAG pipeline completely independent of the underlying vector DB.
"""

from dataclasses import dataclass
from typing import Protocol

import httpx
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import KnowledgeChunk

PINECONE_CONTROL_PLANE = "https://api.pinecone.io"


class VectorStoreError(Exception):
    """Raised on vector database configuration or network errors."""


@dataclass
class ChunkRecord:
    """Chunk ready to be indexed in either pgvector or Pinecone."""

    chunk_key: str
    source_type: str  # place | article | food | route
    source_id: int
    title: str
    url: str
    content: str
    embedding: list[float]


@dataclass
class RetrievedChunk:
    """Search hit returned by a VectorStore, ranked by cosine similarity (0..1)."""

    chunk_key: str
    source_type: str
    source_id: int
    title: str
    url: str
    content: str
    score: float


class VectorStore(Protocol):
    name: str

    async def upsert(self, chunks: list[ChunkRecord], db: AsyncSession | None = None) -> int: ...

    async def search(
        self,
        query_embedding: list[float],
        top_k: int = 5,
        db: AsyncSession | None = None,
    ) -> list[RetrievedChunk]: ...


class PgVectorStore:
    """PostgreSQL + pgvector implementation using cosine distance (`<=>`)."""

    name = "pgvector"

    async def upsert(self, chunks: list[ChunkRecord], db: AsyncSession | None = None) -> int:
        if db is None:
            raise VectorStoreError("PgVectorStore requires an AsyncSession")
        for c in chunks:
            row = {
                "chunk_key": c.chunk_key,
                "source_type": c.source_type,
                "source_id": c.source_id,
                "title": c.title,
                "url": c.url,
                "content": c.content,
                "embedding": c.embedding,
            }
            stmt = insert(KnowledgeChunk).values(**row)
            update_cols = {k: stmt.excluded[k] for k in row if k != "chunk_key"}
            await db.execute(
                stmt.on_conflict_do_update(index_elements=["chunk_key"], set_=update_cols)
            )
        await db.commit()
        return len(chunks)

    async def search(
        self,
        query_embedding: list[float],
        top_k: int = 5,
        db: AsyncSession | None = None,
    ) -> list[RetrievedChunk]:
        if db is None:
            raise VectorStoreError("PgVectorStore requires an AsyncSession")
        # pgvector cosine_distance is (1 - cosine_similarity), so similarity = 1 - distance.
        distance = KnowledgeChunk.embedding.cosine_distance(query_embedding)
        stmt = (
            select(KnowledgeChunk, (1.0 - distance).label("score"))
            .order_by(distance)
            .limit(top_k)
        )
        rows = (await db.execute(stmt)).all()
        return [
            RetrievedChunk(
                chunk_key=chunk.chunk_key,
                source_type=chunk.source_type,
                source_id=chunk.source_id,
                title=chunk.title,
                url=chunk.url,
                content=chunk.content,
                score=float(score),
            )
            for chunk, score in rows
        ]


class PineconeVectorStore:
    """Pinecone Serverless REST API implementation (async httpx, no blocking SDK)."""

    name = "pinecone"

    def __init__(self) -> None:
        self._resolved_host: str | None = None

    def _headers(self) -> dict[str, str]:
        if not settings.pinecone_api_key:
            raise VectorStoreError(
                "PINECONE_API_KEY is not set in .env. Set it or switch VECTOR_STORE=pgvector."
            )
        return {
            "Api-Key": settings.pinecone_api_key,
            "Content-Type": "application/json",
            "X-Pinecone-API-Version": "2024-07",
        }

    async def _get_index_host(self) -> str:
        if settings.pinecone_index_host:
            host = settings.pinecone_index_host.strip().rstrip("/")
            return host if host.startswith("https://") else f"https://{host}"
        if self._resolved_host:
            return self._resolved_host

        # Auto-resolve the index host URL from Pinecone's control plane using PINECONE_INDEX_NAME.
        url = f"{PINECONE_CONTROL_PLANE}/indexes/{settings.pinecone_index_name}"
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                res = await client.get(url, headers=self._headers())
                if res.status_code != 200:
                    raise VectorStoreError(
                        f"Could not resolve Pinecone index '{settings.pinecone_index_name}' "
                        f"({res.status_code}): {res.text}"
                    )
                host = res.json()["host"]
        except VectorStoreError:
            raise
        except (httpx.HTTPError, KeyError, ValueError) as exc:
            raise VectorStoreError(f"Pinecone control-plane request failed: {exc}") from exc

        self._resolved_host = host if host.startswith("https://") else f"https://{host}"
        return self._resolved_host

    async def upsert(self, chunks: list[ChunkRecord], db: AsyncSession | None = None) -> int:
        host = await self._get_index_host()
        url = f"{host}/vectors/upsert"
        batch_size = 50
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                for start in range(0, len(chunks), batch_size):
                    batch = chunks[start : start + batch_size]
                    payload = {
                        "namespace": settings.pinecone_namespace,
                        "vectors": [
                            {
                                "id": c.chunk_key,
                                "values": c.embedding,
                                "metadata": {
                                    "source_type": c.source_type,
                                    "source_id": c.source_id,
                                    "title": c.title,
                                    "url": c.url,
                                    "content": c.content,
                                },
                            }
                            for c in batch
                        ],
                    }
                    res = await client.post(url, headers=self._headers(), json=payload)
                    if res.status_code != 200:
                        raise VectorStoreError(
                            f"Pinecone upsert failed ({res.status_code}): {res.text}"
                        )
        except VectorStoreError:
            raise
        except httpx.HTTPError as exc:
            raise VectorStoreError(f"Pinecone upsert network error: {exc}") from exc
        return len(chunks)

    async def search(
        self,
        query_embedding: list[float],
        top_k: int = 5,
        db: AsyncSession | None = None,
    ) -> list[RetrievedChunk]:
        host = await self._get_index_host()
        url = f"{host}/query"
        payload = {
            "namespace": settings.pinecone_namespace,
            "vector": query_embedding,
            "topK": top_k,
            "includeMetadata": True,
        }
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                res = await client.post(url, headers=self._headers(), json=payload)
                if res.status_code != 200:
                    raise VectorStoreError(
                        f"Pinecone query failed ({res.status_code}): {res.text}"
                    )
                matches = res.json().get("matches", [])
        except VectorStoreError:
            raise
        except (httpx.HTTPError, ValueError) as exc:
            raise VectorStoreError(f"Pinecone query network error: {exc}") from exc

        results: list[RetrievedChunk] = []
        for match in matches:
            meta = match.get("metadata") or {}
            results.append(
                RetrievedChunk(
                    chunk_key=str(match.get("id", "")),
                    source_type=str(meta.get("source_type", "place")),
                    source_id=int(meta.get("source_id", 0)),
                    title=str(meta.get("title", "")),
                    url=str(meta.get("url", "/destinations")),
                    content=str(meta.get("content", "")),
                    score=float(match.get("score", 0.0)),
                )
            )
        return results


_pgvector_store = PgVectorStore()
_pinecone_store = PineconeVectorStore()


def get_vector_store(override: str | None = None) -> VectorStore:
    """Return the active VectorStore based on `VECTOR_STORE` env var."""
    chosen = (override or settings.vector_store).lower().strip()
    if chosen == "pinecone":
        return _pinecone_store
    return _pgvector_store
