"""add a description to lessons

Revision ID: 0010_lesson_description
Revises: 0009_review_video
Create Date: 2026-12-08
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0010_lesson_description"
down_revision: str | None = "0009_review_video"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("lessons")}
    if "description" not in columns:
        op.add_column("lessons", sa.Column("description", sa.Text(), nullable=False, server_default=""))


def downgrade() -> None:
    op.drop_column("lessons", "description")
