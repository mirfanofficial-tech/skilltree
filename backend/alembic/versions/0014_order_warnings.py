"""remember what is needed to warn about suspicious product orders

Revision ID: 0014_order_warnings
Revises: 0013_product_commissions
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0014_order_warnings"
down_revision: str | None = "0013_product_commissions"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("product_orders")}
    if "receipt_hash" in columns:
        return
    op.add_column("product_orders", sa.Column("receipt_hash", sa.String(64), nullable=False, server_default=""))
    op.add_column("product_orders", sa.Column("self_referral", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_index("ix_product_orders_receipt_hash", "product_orders", ["receipt_hash"])


def downgrade() -> None:
    op.drop_index("ix_product_orders_receipt_hash", "product_orders")
    op.drop_column("product_orders", "self_referral")
    op.drop_column("product_orders", "receipt_hash")
