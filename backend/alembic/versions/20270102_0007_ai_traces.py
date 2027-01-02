"""Add ai_traces table for Sprint E AI Observability & telemetry.

Revision ID: 0007
Revises: 0006
Create Date: 2027-01-02
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ai_traces",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("endpoint", sa.String(40), nullable=False),
        sa.Column("model", sa.String(80), nullable=False),
        sa.Column("mode", sa.String(40), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("latency_ms", sa.Integer, nullable=False),
        sa.Column("input_chars", sa.Integer, nullable=False, server_default="0"),
        sa.Column("output_chars", sa.Integer, nullable=False, server_default="0"),
        sa.Column("est_input_tokens", sa.Integer, nullable=False, server_default="0"),
        sa.Column("est_output_tokens", sa.Integer, nullable=False, server_default="0"),
        sa.Column("input_preview", sa.String(240), nullable=False, server_default=""),
        sa.Column("error_message", sa.Text, nullable=True),
        sa.Column("metadata_json", postgresql.JSONB, nullable=False, server_default="{}"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_ai_traces_endpoint", "ai_traces", ["endpoint"])
    op.create_index("ix_ai_traces_mode", "ai_traces", ["mode"])
    op.create_index("ix_ai_traces_status", "ai_traces", ["status"])
    op.create_index("ix_ai_traces_created_at", "ai_traces", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_ai_traces_created_at", table_name="ai_traces")
    op.drop_index("ix_ai_traces_status", table_name="ai_traces")
    op.drop_index("ix_ai_traces_mode", table_name="ai_traces")
    op.drop_index("ix_ai_traces_endpoint", table_name="ai_traces")
    op.drop_table("ai_traces")
