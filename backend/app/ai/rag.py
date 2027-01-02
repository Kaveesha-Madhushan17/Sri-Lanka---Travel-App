"""Hybrid RAG (Corrective RAG) pipeline for the Sri Lanka AI Concierge.

Flow:
  1. Embed user question (768-d vector).
  2. Query active VectorStore (`pgvector` OR `pinecone`) for top-K matching chunks.
  3. If top similarity >= `rag_similarity_threshold`:
       -> Mode "verified_db": stream answer strictly from retrieved Tour Sri chunks
          and emit clickable internal links (`/destinations/sigiriya`, `/culture#...`).
  4. Else if `rag_web_fallback_enabled`:
       -> Mode "web_search": call Gemini with Google Search Grounding under a strict
          Sri Lanka travel scope guardrail, returning web citations.
  5. Else:
       -> Mode "no_data": honestly state the app has no verified data on that topic.
"""

from collections.abc import AsyncGenerator
import json
import time

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import embeddings, llm
from app.ai.vector_store import RetrievedChunk, VectorStoreError, get_vector_store
from app.core.config import settings
from app.services.observability_service import record_ai_trace

VERIFIED_DB_SYSTEM_PROMPT = """You are Tour Sri's AI Travel Concierge for Sri Lanka.
Answer the traveller's question using ONLY the verified Tour Sri context provided below.

Rules:
- Be concise, practical, and friendly (use bullet points when helpful).
- Do NOT invent fees, schedules, or facts that are not in the context.
- If the context partially answers the question (e.g. mentions steep climbs or tips when asked about kids), give an honest, practical answer grounded in those facts.
- If the context does not contain enough information to answer at all, say clearly that Tour Sri's verified database does not have that detail yet.
- Never mention "context chunks" or internal IDs; speak naturally as a helpful local guide."""

WEB_FALLBACK_SYSTEM_PROMPT = """You are Tour Sri's AI Travel Concierge for Sri Lanka.
The user's question was not found in Tour Sri's internal database, so you have Google Search enabled.

Rules:
- FIRST check if the question is about Sri Lanka travel, tourism, culture, weather, visas, transport, food, or places.
- If the question is NOT related to Sri Lanka travel (for example coding, math, politics, or general trivia), politely refuse in one sentence and explain that you only answer Sri Lanka travel questions.
- For valid Sri Lanka travel questions, provide a clear, concise, practical answer grounded in your Google Search results."""


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _dedupe_sources(chunks: list[RetrievedChunk]) -> list[dict]:
    seen: set[str] = set()
    sources: list[dict] = []
    for c in chunks:
        if c.url in seen:
            continue
        seen.add(c.url)
        sources.append(
            {
                "title": c.title,
                "url": c.url,
                "source_type": c.source_type,
                "score": round(c.score, 3),
                "external": False,
            }
        )
    return sources


def _format_context(chunks: list[RetrievedChunk]) -> str:
    blocks = []
    for idx, c in enumerate(chunks, start=1):
        blocks.append(f"[{idx}] {c.title} ({c.source_type})\n{c.content}")
    return "\n\n---\n\n".join(blocks)


async def stream_rag_answer(
    question: str,
    db: AsyncSession,
    *,
    store_override: str | None = None,
) -> AsyncGenerator[str, None]:
    """Yield Server-Sent Events (`meta`, `token`, `done`, or `error`) for a chat turn."""
    started = time.perf_counter()
    store = get_vector_store(store_override)

    try:
        if await store.uses_integrated_embeddings():
            # Pinecone 2026 Document Schema embeds the query server-side!
            hits = await store.search(
                None,
                top_k=settings.rag_top_k,
                db=db,
                query_text=question,
            )
            # llama-text-embed-v2 cosine scores sit lower than Gemini embeddings;
            # 0.35 cleanly keeps multi-topic Tour Sri hits (~0.38-0.85) while filtering out-of-DB queries (<0.25).
            threshold = min(settings.rag_similarity_threshold, 0.35)
        else:
            dims = await store.get_dimensions()
            query_vec = await embeddings.embed_text(
                question,
                task_type="RETRIEVAL_QUERY",
                dimensions=dims,
            )
            hits = await store.search(
                query_vec,
                top_k=settings.rag_top_k,
                db=db,
                query_text=question,
            )
            threshold = settings.rag_similarity_threshold
    except (embeddings.EmbeddingError, VectorStoreError) as exc:
        await record_ai_trace(
            db,
            endpoint="chat",
            model=settings.gemini_model,
            mode="retrieval_error",
            status="error",
            latency_ms=int((time.perf_counter() - started) * 1000),
            input_text=question,
            error_message=str(exc),
            metadata={"vector_store": store.name},
        )
        yield _sse("error", {"detail": str(exc)})
        return

    # Filter chunks that meet the relevance threshold.
    relevant = [h for h in hits if h.score >= threshold]

    # --- Path A: Verified Tour Sri Database Hit ---
    if relevant:
        sources = _dedupe_sources(relevant)
        yield _sse(
            "meta",
            {
                "mode": "verified_db",
                "vector_store": store.name,
                "sources": sources,
            },
        )
        user_prompt = (
            f"Verified Tour Sri Context:\n{_format_context(relevant)}\n\n"
            f"Traveller Question: {question}"
        )
        answer_parts: list[str] = []
        try:
            async for token in llm.stream_chat(VERIFIED_DB_SYSTEM_PROMPT, user_prompt):
                answer_parts.append(token)
                yield _sse("token", {"text": token})
        except llm.LLMError as exc:
            await record_ai_trace(
                db,
                endpoint="chat",
                model=settings.gemini_model,
                mode="verified_db",
                status="error",
                latency_ms=int((time.perf_counter() - started) * 1000),
                input_text=question,
                error_message=str(exc),
                metadata={"vector_store": store.name, "sources_count": len(sources)},
            )
            yield _sse("error", {"detail": str(exc)})
            return
        await record_ai_trace(
            db,
            endpoint="chat",
            model=settings.gemini_model,
            mode="verified_db",
            status="ok",
            latency_ms=int((time.perf_counter() - started) * 1000),
            input_text=question,
            output_text="".join(answer_parts),
            metadata={"vector_store": store.name, "sources_count": len(sources)},
        )
        yield _sse("done", {})
        return

    # --- Path B: Hybrid Web Search Fallback (Gemini Google Search Grounding) ---
    if settings.rag_web_fallback_enabled:
        try:
            answer, web_sources = await llm.web_grounded_chat(
                WEB_FALLBACK_SYSTEM_PROMPT,
                question,
            )
        except llm.LLMError as exc:
            await record_ai_trace(
                db,
                endpoint="chat",
                model=settings.gemini_model,
                mode="web_search",
                status="error",
                latency_ms=int((time.perf_counter() - started) * 1000),
                input_text=question,
                error_message=str(exc),
                metadata={"vector_store": store.name},
            )
            yield _sse("error", {"detail": str(exc)})
            return

        sources = [
            {
                "title": s.title,
                "url": s.url,
                "source_type": "web",
                "score": None,
                "external": True,
            }
            for s in web_sources
        ]
        yield _sse(
            "meta",
            {
                "mode": "web_search",
                "vector_store": store.name,
                "sources": sources,
            },
        )
        # Emit answer cleanly in SSE token chunks so the frontend consumes one uniform protocol.
        chunk_size = 80
        for i in range(0, len(answer), chunk_size):
            yield _sse("token", {"text": answer[i : i + chunk_size]})
        await record_ai_trace(
            db,
            endpoint="chat",
            model=settings.gemini_model,
            mode="web_search",
            status="ok",
            latency_ms=int((time.perf_counter() - started) * 1000),
            input_text=question,
            output_text=answer,
            metadata={"vector_store": store.name, "sources_count": len(sources)},
        )
        yield _sse("done", {})
        return

    # --- Path C: Strict No-Data Fallback ---
    no_data_msg = (
        "I don't have verified information about that in Tour Sri's database yet. "
        "Try asking about Sri Lankan destinations, seasons, food, transport routes, "
        "or temple etiquette."
    )
    yield _sse(
        "meta",
        {
            "mode": "no_data",
            "vector_store": store.name,
            "sources": [],
        },
    )
    yield _sse("token", {"text": no_data_msg})
    await record_ai_trace(
        db,
        endpoint="chat",
        model=settings.gemini_model,
        mode="no_data",
        status="ok",
        latency_ms=int((time.perf_counter() - started) * 1000),
        input_text=question,
        output_text=no_data_msg,
        metadata={"vector_store": store.name},
    )
    yield _sse("done", {})
