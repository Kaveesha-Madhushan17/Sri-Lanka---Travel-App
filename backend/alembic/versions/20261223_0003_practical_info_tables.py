"""Add foods, travel_routes, and articles tables for Phase 3 practical info.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "foods",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(150), nullable=False),
        sa.Column("slug", sa.String(150), nullable=False),
        sa.Column("description", sa.Text, nullable=False),
        sa.Column("spice_level", sa.Integer, nullable=False),
        sa.Column("where_to_try", sa.String(300), nullable=False),
        sa.CheckConstraint("spice_level >= 1 AND spice_level <= 5", name="ck_foods_spice_level"),
    )
    op.create_index("ix_foods_slug", "foods", ["slug"], unique=True)

    op.create_table(
        "travel_routes",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("from_location", sa.String(120), nullable=False),
        sa.Column("to_location", sa.String(120), nullable=False),
        sa.Column("mode", sa.String(20), nullable=False),
        sa.Column("duration_minutes", sa.Integer, nullable=False),
        sa.Column("approx_cost_lkr", sa.Integer),
        sa.Column("notes", sa.Text, nullable=False, server_default=""),
        sa.UniqueConstraint("from_location", "to_location", "mode", name="uq_travel_routes_route"),
    )
    op.create_index("ix_travel_routes_from_location", "travel_routes", ["from_location"])
    op.create_index("ix_travel_routes_to_location", "travel_routes", ["to_location"])
    op.create_index("ix_travel_routes_mode", "travel_routes", ["mode"])

    op.create_table(
        "articles",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("slug", sa.String(200), nullable=False),
        sa.Column("section", sa.String(40), nullable=False),
        sa.Column("content", sa.Text, nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_articles_slug", "articles", ["slug"], unique=True)
    op.create_index("ix_articles_section", "articles", ["section"])


def downgrade() -> None:
    op.drop_table("articles")
    op.drop_table("travel_routes")
    op.drop_table("foods")
