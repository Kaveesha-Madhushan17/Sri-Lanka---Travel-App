"""AI Concierge chat endpoints (SSE streaming + status check)."""

from typing import Literal

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.rag import stream_rag_answer
from app.core.config import settings
from app.core.rate_limit import ai_rate_limiter
from app.db.session import get_db
from app.models import KnowledgeChunk

router = APIRouter(prefix="/chat", tags=["ai"])


class ChatRequest(BaseModel):
    question: str = Field(min_length=2, max_length=1000)
    vector_store: Literal["pgvector", "pinecone"] | None = None


class ChatStatusOut(BaseModel):
    ai_configured: bool
    llm_model: str
    embedding_model: str
    vector_store: str
    pinecone_configured: bool
    pgvector_chunks: int
    web_fallback_enabled: bool


@router.get("/status", response_model=ChatStatusOut)
async def chat_status(db: AsyncSession = Depends(get_db)) -> ChatStatusOut:
    count = await db.scalar(select(func.count()).select_from(KnowledgeChunk))
    return ChatStatusOut(
        ai_configured=settings.ai_configured,
        llm_model=settings.gemini_model,
        embedding_model=settings.gemini_embedding_model,
        vector_store=settings.vector_store,
        pinecone_configured=settings.pinecone_configured,
        pgvector_chunks=count or 0,
        web_fallback_enabled=settings.rag_web_fallback_enabled,
    )


@router.post("", dependencies=[Depends(ai_rate_limiter)])
async def chat(body: ChatRequest, db: AsyncSession = Depends(get_db)):
    """Stream an AI Concierge answer using Server-Sent Events (SSE)."""
    return StreamingResponse(
        stream_rag_answer(
            body.question.strip(),
            db,
            store_override=body.vector_store,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",  # prevents reverse proxies (Caddy/Nginx) from buffering SSE
        },
    )
