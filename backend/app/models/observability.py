"""AI Observability model: logs latency, mode, token estimates, and status of every AI/MCP call."""

from datetime import datetime

from sqlalchemy import DateTime, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class AITrace(Base):
    __tablename__ = "ai_traces"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # Logical endpoint or subsystem: chat | plan | replan_day | lens | translate | mcp_tool
    endpoint: Mapped[str] = mapped_column(String(40), index=True)
    model: Mapped[str] = mapped_column(String(80))
    # Execution mode: verified_db | web_search | no_data | langgraph_4agent | replan | vision | translate | mcp
    mode: Mapped[str] = mapped_column(String(40), index=True)
    status: Mapped[str] = mapped_column(String(16), index=True)  # ok | error
    latency_ms: Mapped[int] = mapped_column(Integer)
    input_chars: Mapped[int] = mapped_column(Integer, default=0)
    output_chars: Mapped[int] = mapped_column(Integer, default=0)
    est_input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    est_output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    input_preview: Mapped[str] = mapped_column(String(240), default="")
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    metadata_json: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        index=True,
    )
