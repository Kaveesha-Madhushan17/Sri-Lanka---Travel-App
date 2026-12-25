"""Add accommodations and itineraries tables for Phase 6 multi-agent trip planning.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-23
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "accommodations",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("slug", sa.String(200), nullable=False),
        sa.Column("region_id", sa.Integer, sa.ForeignKey("regions.id"), nullable=False),
        sa.Column("town", sa.String(120), nullable=False),
        sa.Column("stay_type", sa.String(40), nullable=False),
        sa.Column("budget_tier", sa.String(20), nullable=False),
        sa.Column("price_per_night_usd", sa.Numeric(8, 2), nullable=False),
        sa.Column("description", sa.Text, nullable=False),
        sa.Column("highlights", postgresql.ARRAY(sa.Text), nullable=False),
        sa.Column("latitude", sa.Float, nullable=False),
        sa.Column("longitude", sa.Float, nullable=False),
        sa.Column("is_published", sa.Boolean, nullable=False, server_default=sa.true()),
    )
    op.create_index("ix_accommodations_slug", "accommodations", ["slug"], unique=True)
    op.create_index("ix_accommodations_region_id", "accommodations", ["region_id"])
    op.create_index("ix_accommodations_town", "accommodations", ["town"])
    op.create_index("ix_accommodations_budget_tier", "accommodations", ["budget_tier"])

    op.create_table(
        "itineraries",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer,
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(250), nullable=False),
        sa.Column("days", sa.Integer, nullable=False),
        sa.Column("preferences", postgresql.JSONB, nullable=False),
        sa.Column("data", postgresql.JSONB, nullable=False),
        sa.Column("share_token", sa.String(64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_itineraries_user_id", "itineraries", ["user_id"])
    op.create_index("ix_itineraries_share_token", "itineraries", ["share_token"], unique=True)


def downgrade() -> None:
    op.drop_table("itineraries")
    op.drop_table("accommodations")
