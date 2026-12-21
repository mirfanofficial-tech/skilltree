"""add a thumbnail picture to packages

Revision ID: 0020_package_thumbnail
Revises: 0019_user_referrer
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0020_package_thumbnail"
down_revision: str | None = "0019_user_referrer"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("packages")}
    if "thumbnail_url" in columns:
        return
    with op.batch_alter_table("packages") as batch:
        batch.add_column(sa.Column("thumbnail_url", sa.String(length=500), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("packages") as batch:
        batch.drop_column("thumbnail_url")
