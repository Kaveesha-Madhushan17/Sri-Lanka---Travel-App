"""Add PostgreSQL full-text search GIN index on places (name, descriptions, tags).

Revision ID: 0002
Revises: 0001
Create Date: 2026-11-01
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # PostgreSQL marks the built-in `array_to_string(anyarray, text)` as STABLE
    # because some array element types (like timestamptz) depend on session
    # settings. Expression indexes require IMMUTABLE functions, so we wrap
    # `array_to_string(text[], text)` in an IMMUTABLE SQL helper.
    op.execute(
        """
        CREATE OR REPLACE FUNCTION immutable_array_to_string(text[], text)
        RETURNS text
        LANGUAGE sql
        IMMUTABLE PARALLEL SAFE
        AS $$ SELECT coalesce(array_to_string($1, $2), '') $$;
        """
    )

    # GIN (Generalized Inverted Index) maps each stemmed lexeme ("word root")
    # to the rows where it appears, making `@@` full-text queries fast.
    op.execute(
        """
        CREATE INDEX ix_places_search ON places USING gin (
            to_tsvector(
                'english',
                coalesce(name, '') || ' ' ||
                coalesce(short_description, '') || ' ' ||
                coalesce(description, '') || ' ' ||
                immutable_array_to_string(tags, ' ')
            )
        );
        """
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_places_search;")
    op.execute("DROP FUNCTION IF EXISTS immutable_array_to_string(text[], text);")

