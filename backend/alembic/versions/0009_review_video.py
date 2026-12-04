"""add a video link to reviews

Revision ID: 0009_review_video
Revises: 0008_admin_roles
Create Date: 2026-12-04
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0009_review_video"
down_revision: str | None = "0008_admin_roles"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("reviews")}
    if "video_url" not in columns:
        op.add_column("reviews", sa.Column("video_url", sa.String(500), nullable=False, server_default=""))


def downgrade() -> None:
    op.drop_column("reviews", "video_url")
