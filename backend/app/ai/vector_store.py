"""Swappable VectorStore abstraction supporting BOTH `pgvector` and `Pinecone`.

Switch seamlessly via `.env` (or right in the /chat UI):
  VECTOR_STORE=pgvector   -> Built-in PostgreSQL pgvector (HNSW cosine index)
  VECTOR_STORE=pinecone   -> Pinecone Serverless Cloud (supports BOTH classic Vector
                             indexes AND Pinecone 2026 Document Schema indexes with
                             integrated `llama-text-embed-v2` inference!)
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
PINECONE_API_VERSION = "2026-07"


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

    async def uses_integrated_embeddings(self) -> bool: ...

    async def get_dimensions(self) -> int: ...

    async def upsert(self, chunks: list[ChunkRecord], db: AsyncSession | None = None) -> int: ...

    async def search(
        self,
        query_embedding: list[float] | None,
        top_k: int = 5,
        db: AsyncSession | None = None,
        query_text: str | None = None,
    ) -> list[RetrievedChunk]: ...


class PgVectorStore:
    """PostgreSQL + pgvector implementation using cosine distance (`<=>`)."""

    name = "pgvector"

    async def uses_integrated_embeddings(self) -> bool:
        return False

    async def get_dimensions(self) -> int:
        return settings.embedding_dimensions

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
        query_embedding: list[float] | None,
        top_k: int = 5,
        db: AsyncSession | None = None,
        query_text: str | None = None,
    ) -> list[RetrievedChunk]:
        if db is None or not query_embedding:
            raise VectorStoreError("PgVectorStore requires an AsyncSession and query_embedding")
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
    """Pinecone Serverless REST API store.

    Automatically detects whether the configured index uses:
    - Pinecone 2026 Document Schema (integrated server-side embeddings via Documents API), or
    - Classic dense Vector Index (`/vectors/upsert` and `/query`).
    """

    name = "pinecone"

    def __init__(self) -> None:
        self._resolved_host: str | None = None
        self._resolved_dimension: int | None = None
        self._embed_field: str | None = None  # set when index has a document schema
        self._inspected: bool = False

    def _headers(self) -> dict[str, str]:
        if not settings.pinecone_api_key:
            raise VectorStoreError(
                "PINECONE_API_KEY is not set in .env. Set it or switch VECTOR_STORE=pgvector."
            )
        return {
            "Api-Key": settings.pinecone_api_key,
            "Content-Type": "application/json",
            "X-Pinecone-API-Version": PINECONE_API_VERSION,
        }

    async def _inspect_index(self) -> None:
        if self._inspected:
            return
        self._inspected = True
        if not settings.pinecone_index_name:
            return
        url = f"{PINECONE_CONTROL_PLANE}/indexes/{settings.pinecone_index_name}"
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                res = await client.get(url, headers=self._headers())
                if res.status_code != 200:
                    return
                info = res.json()
        except (httpx.HTTPError, ValueError):
            return

        if info.get("host"):
            host = str(info["host"]).rstrip("/")
            self._resolved_host = host if host.startswith("https://") else f"https://{host}"
        if info.get("dimension"):
            self._resolved_dimension = int(info["dimension"])

        # Detect 2026 Document Schema with integrated embedding field (e.g. "chunk_text").
        schema_fields = (info.get("schema") or {}).get("fields") or {}
        for field_name, field_cfg in schema_fields.items():
            if isinstance(field_cfg, dict) and field_cfg.get("embed"):
                self._embed_field = field_name
                embed_dim = field_cfg["embed"].get("dimension")
                if embed_dim:
                    self._resolved_dimension = int(embed_dim)
                break

    async def uses_integrated_embeddings(self) -> bool:
        await self._inspect_index()
        return self._embed_field is not None

    async def get_dimensions(self) -> int:
        await self._inspect_index()
        return self._resolved_dimension or settings.embedding_dimensions

    async def _get_index_host(self) -> str:
        if settings.pinecone_index_host:
            host = settings.pinecone_index_host.strip().rstrip("/")
            return host if host.startswith("https://") else f"https://{host}"
        await self._inspect_index()
        if not self._resolved_host:
            raise VectorStoreError(
                f"Could not resolve host for Pinecone index '{settings.pinecone_index_name}'."
            )
        return self._resolved_host

    async def upsert(self, chunks: list[ChunkRecord], db: AsyncSession | None = None) -> int:
        await self._inspect_index()
        host = await self._get_index_host()

        # --- Path 1: Pinecone 2026 Document Schema API ---
        if self._embed_field:
            ns = settings.pinecone_namespace
            url = f"{host}/namespaces/{ns}/documents/upsert"
            batch_size = 40
            try:
                async with httpx.AsyncClient(timeout=45.0) as client:
                    for start in range(0, len(chunks), batch_size):
                        batch = chunks[start : start + batch_size]
                        payload = {
                            "documents": [
                                {
                                    "_id": c.chunk_key,
                                    self._embed_field: c.content,
                                    "title": c.title,
                                    "url": c.url,
                                    "source_type": c.source_type,
                                    "source_id": c.source_id,
                                }
                                for c in batch
                            ]
                        }
                        res = await client.post(url, headers=self._headers(), json=payload)
                        if res.status_code not in (200, 202):
                            raise VectorStoreError(
                                f"Pinecone documents upsert failed ({res.status_code}): {res.text}"
                            )
            except VectorStoreError:
                raise
            except httpx.HTTPError as exc:
                raise VectorStoreError(f"Pinecone documents upsert network error: {exc}") from exc
            return len(chunks)

        # --- Path 2: Classic Vector Index API ---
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
        query_embedding: list[float] | None,
        top_k: int = 5,
        db: AsyncSession | None = None,
        query_text: str | None = None,
    ) -> list[RetrievedChunk]:
        await self._inspect_index()
        host = await self._get_index_host()

        # --- Path 1: Pinecone 2026 Document Schema Search ---
        if self._embed_field:
            if not query_text:
                raise VectorStoreError("Document-schema Pinecone search requires query_text")
            ns = settings.pinecone_namespace
            url = f"{host}/namespaces/{ns}/documents/search"
            payload = {
                "score_by": [
                    {
                        "type": "embed",
                        "field": self._embed_field,
                        "query": query_text,
                    }
                ],
                "top_k": top_k,
                "include_fields": [self._embed_field, "title", "url", "source_type", "source_id"],
            }
            try:
                async with httpx.AsyncClient(timeout=20.0) as client:
                    res = await client.post(url, headers=self._headers(), json=payload)
                    if res.status_code != 200:
                        raise VectorStoreError(
                            f"Pinecone documents search failed ({res.status_code}): {res.text}"
                        )
                    matches = res.json().get("matches", [])
            except VectorStoreError:
                raise
            except (httpx.HTTPError, ValueError) as exc:
                raise VectorStoreError(f"Pinecone documents search error: {exc}") from exc

            results: list[RetrievedChunk] = []
            for match in matches:
                fields = match.get("fields") or match
                results.append(
                    RetrievedChunk(
                        chunk_key=str(match.get("_id", "")),
                        source_type=str(fields.get("source_type", "place")),
                        source_id=int(fields.get("source_id", 0)),
                        title=str(fields.get("title", "")),
                        url=str(fields.get("url", "/destinations")),
                        content=str(fields.get(self._embed_field, "")),
                        score=float(match.get("_score", 0.0)),
                    )
                )
            return results

        # --- Path 2: Classic Vector Index Search ---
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

        results = []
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
