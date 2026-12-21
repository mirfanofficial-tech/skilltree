"""remember who referred each user at sign-up

Revision ID: 0019_user_referrer
Revises: 0018_skillstree_brand
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0019_user_referrer"
down_revision: str | None = "0018_skillstree_brand"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("users")}
    if "referred_by_affiliate_id" in columns:
        return
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("referred_by_affiliate_id", sa.Uuid(), nullable=True))
        batch.create_index("ix_users_referred_by_affiliate_id", ["referred_by_affiliate_id"])


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_index("ix_users_referred_by_affiliate_id")
        batch.drop_column("referred_by_affiliate_id")
