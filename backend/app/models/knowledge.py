"""Knowledge chunks table storing text + pgvector embeddings for RAG (Phase 5)."""

from datetime import datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

EMBEDDING_DIMENSIONS = 768


class KnowledgeChunk(Base):
    __tablename__ = "knowledge_chunks"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Deterministic key (e.g. "place:sigiriya:0") so scripts/embed.py is idempotent.
    chunk_key: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    source_type: Mapped[str] = mapped_column(String(30), index=True)  # place|article|food|route
    source_id: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(250))
    url: Mapped[str] = mapped_column(String(300))  # clickable frontend link, e.g. /destinations/sigiriya
    content: Mapped[str] = mapped_column(Text)
    embedding: Mapped[list[float]] = mapped_column(Vector(EMBEDDING_DIMENSIONS))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
