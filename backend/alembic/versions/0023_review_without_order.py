"""let the admin write a product review without an order

Revision ID: 0023_review_without_order
Revises: 0022_team_photo
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0023_review_without_order"
down_revision: str | None = "0022_team_photo"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    columns = {c["name"]: c for c in sa.inspect(op.get_bind()).get_columns("product_reviews")}
    if columns["order_id"]["nullable"]:
        return
    with op.batch_alter_table("product_reviews") as batch:
        batch.alter_column("order_id", existing_type=sa.Uuid(), nullable=True)


def downgrade() -> None:
    op.execute("DELETE FROM product_reviews WHERE order_id IS NULL")
    with op.batch_alter_table("product_reviews") as batch:
        batch.alter_column("order_id", existing_type=sa.Uuid(), nullable=False)
