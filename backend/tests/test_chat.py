"""Tests for Phase 5 AI Concierge: pgvector store, Pinecone store, and Hybrid RAG SSE chat."""

import asyncio
import json
from unittest.mock import AsyncMock

import httpx

from app.ai import embeddings, llm, vector_store
from app.ai.vector_store import ChunkRecord, PgVectorStore, PineconeVectorStore
from app.core.config import settings
from tests.conftest import TestSession


def _unit_vec(index: int, dim: int = 768) -> list[float]:
    """Create a deterministic unit vector pointing along axis `index`."""
    v = [0.0] * dim
    v[index] = 1.0
    return v


def _parse_sse(raw_text: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    for block in raw_text.strip().split("\n\n"):
        event_name = ""
        data_line = ""
        for line in block.splitlines():
            if line.startswith("event:"):
                event_name = line[6:].strip()
            elif line.startswith("data:"):
                data_line = line[5:].strip()
        if event_name and data_line:
            events.append((event_name, json.loads(data_line)))
    return events


def test_chat_status_endpoint(client):
    res = client.get("/api/v1/chat/status")
    assert res.status_code == 200
    body = res.json()
    assert "ai_configured" in body
    assert body["vector_store"] in ("pgvector", "pinecone")
    assert isinstance(body["pgvector_chunks"], int)


def test_pgvector_upsert_and_cosine_search():
    store = PgVectorStore()

    async def _run():
        async with TestSession() as db:
            await store.upsert(
                [
                    ChunkRecord(
                        chunk_key="place:sigiriya:0",
                        source_type="place",
                        source_id=1,
                        title="Sigiriya Rock Fortress",
                        url="/destinations/sigiriya",
                        content="Sigiriya is a 200 m rock fortress with steep steps. Start early with kids.",
                        embedding=_unit_vec(0),
                    ),
                    ChunkRecord(
                        chunk_key="place:mirissa:0",
                        source_type="place",
                        source_id=2,
                        title="Mirissa",
                        url="/destinations/mirissa",
                        content="Mirissa is famous for blue whale watching from Nov to Apr.",
                        embedding=_unit_vec(1),
                    ),
                ],
                db=db,
            )
            hits = await store.search(_unit_vec(0), top_k=2, db=db)
            return hits

    hits = asyncio.run(_run())
    assert hits[0].chunk_key == "place:sigiriya:0"
    assert hits[0].score > 0.99
    assert hits[1].score < 0.01


def test_pinecone_vector_store_upsert_and_query(monkeypatch):
    monkeypatch.setattr(settings, "pinecone_api_key", "test-pinecone-key")
    monkeypatch.setattr(settings, "pinecone_index_host", "https://tour-sri-test.svc.pinecone.io")

    captured_urls: list[str] = []

    class FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, headers=None):
            return httpx.Response(200, json={"dimension": 768, "host": "tour-sri-test.svc.pinecone.io"})

        async def post(self, url, headers=None, json=None):
            captured_urls.append(url)
            if url.endswith("/vectors/upsert"):
                return httpx.Response(200, json={"upsertedCount": len(json["vectors"])})
            if url.endswith("/query"):
                return httpx.Response(
                    200,
                    json={
                        "matches": [
                            {
                                "id": "place:sigiriya:0",
                                "score": 0.92,
                                "metadata": {
                                    "source_type": "place",
                                    "source_id": 1,
                                    "title": "Sigiriya Rock Fortress",
                                    "url": "/destinations/sigiriya",
                                    "content": "Steep climb, start early.",
                                },
                            }
                        ]
                    },
                )
            return httpx.Response(404)

    monkeypatch.setattr(vector_store.httpx, "AsyncClient", FakeAsyncClient)

    store = PineconeVectorStore()

    async def _run():
        count = await store.upsert(
            [
                ChunkRecord(
                    chunk_key="place:sigiriya:0",
                    source_type="place",
                    source_id=1,
                    title="Sigiriya Rock Fortress",
                    url="/destinations/sigiriya",
                    content="Steep climb, start early.",
                    embedding=_unit_vec(0),
                )
            ]
        )
        hits = await store.search(_unit_vec(0), top_k=3)
        return count, hits

    count, hits = asyncio.run(_run())
    assert count == 1
    assert any(u.endswith("/vectors/upsert") for u in captured_urls)
    assert any(u.endswith("/query") for u in captured_urls)
    assert hits[0].title == "Sigiriya Rock Fortress"
    assert hits[0].score == 0.92


def test_chat_sse_verified_db_hit_and_web_fallback(client, monkeypatch):
    # Ensure pgvector has the Sigiriya chunk on axis 0
    store = PgVectorStore()

    async def _seed_chunk():
        async with TestSession() as db:
            await store.upsert(
                [
                    ChunkRecord(
                        chunk_key="place:sigiriya:0",
                        source_type="place",
                        source_id=1,
                        title="Sigiriya Rock Fortress",
                        url="/destinations/sigiriya",
                        content="Sigiriya is a 200 m rock fortress with steep stairs. Bring water and start early.",
                        embedding=_unit_vec(0),
                    )
                ],
                db=db,
            )

    asyncio.run(_seed_chunk())

    # 1. Verified DB Hit (query vector matches axis 0 -> score ~1.0)
    monkeypatch.setattr(embeddings, "embed_text", AsyncMock(return_value=_unit_vec(0)))

    async def fake_stream(system_prompt: str, user_prompt: str):
        assert "Sigiriya" in user_prompt
        yield "Yes, you can visit Sigiriya with kids — "
        yield "start early and bring plenty of water."

    monkeypatch.setattr(llm, "stream_chat", fake_stream)

    res = client.post(
        "/api/v1/chat",
        json={"question": "Can I visit Sigiriya with kids?", "vector_store": "pgvector"},
    )
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/event-stream")
    events = _parse_sse(res.text)

    meta = next(data for ev, data in events if ev == "meta")
    assert meta["mode"] == "verified_db"
    assert meta["vector_store"] == "pgvector"
    assert meta["sources"][0]["url"] == "/destinations/sigiriya"
    assert meta["sources"][0]["external"] is False

    full_text = "".join(data["text"] for ev, data in events if ev == "token")
    assert "Sigiriya with kids" in full_text
    assert events[-1][0] == "done"

    # 2. Low-similarity query (axis 50 -> orthogonal, score ~0.0) triggers Hybrid Web Search Fallback!
    monkeypatch.setattr(embeddings, "embed_text", AsyncMock(return_value=_unit_vec(50)))
    monkeypatch.setattr(
        llm,
        "web_grounded_chat",
        AsyncMock(
            return_value=(
                "Colombo Airport express buses run regularly to Fort.",
                [llm.WebSource(title="Airport Transport Guide", url="https://example.com/cmb-bus")],
            )
        ),
    )

    res2 = client.post(
        "/api/v1/chat",
        json={"question": "Is there a bus from CMB airport at midnight?", "vector_store": "pgvector"},
    )
    assert res2.status_code == 200
    events2 = _parse_sse(res2.text)
    meta2 = next(data for ev, data in events2 if ev == "meta")
    assert meta2["mode"] == "web_search"
    assert meta2["sources"][0]["external"] is True
    assert meta2["sources"][0]["url"] == "https://example.com/cmb-bus"
    assert "express buses" in "".join(data["text"] for ev, data in events2 if ev == "token")


def test_chat_rejects_empty_question(client):
    assert client.post("/api/v1/chat", json={"question": ""}).status_code == 422
