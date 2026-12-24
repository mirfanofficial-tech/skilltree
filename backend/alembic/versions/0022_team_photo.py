"""add a picture to team members

Revision ID: 0022_team_photo
Revises: 0021_discount_codes
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0022_team_photo"
down_revision: str | None = "0021_discount_codes"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("team_members")}
    if "photo_url" in columns:
        return
    with op.batch_alter_table("team_members") as batch:
        batch.add_column(sa.Column("photo_url", sa.String(length=500), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("team_members") as batch:
        batch.drop_column("photo_url")
