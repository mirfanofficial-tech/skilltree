"""add product orders

Revision ID: 0012_product_orders
Revises: 0011_products
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0012_product_orders"
down_revision: str | None = "0011_products"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _money(name: str, **kwargs) -> sa.Column:
    return sa.Column(name, sa.Numeric(12, 2), nullable=False, **kwargs)


def _time(name: str) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=True)


def upgrade() -> None:
    if sa.inspect(op.get_bind()).has_table("product_orders"):
        return
    op.create_table(
        "product_orders",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("number", sa.String(20), nullable=False),
        sa.Column("product_id", sa.Uuid(), sa.ForeignKey("products.id", ondelete="SET NULL"), nullable=True),
        sa.Column("product_name", sa.String(180), nullable=False),
        _money("unit_price"),
        sa.Column("quantity", sa.Integer(), nullable=False),
        _money("delivery_fee"),
        _money("total"),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("customer_name", sa.String(120), nullable=False),
        sa.Column("phone", sa.String(32), nullable=False),
        sa.Column("phone_key", sa.String(10), nullable=False),
        sa.Column("email", sa.String(255), nullable=False, server_default=""),
        sa.Column("address", sa.String(500), nullable=False),
        sa.Column("city", sa.String(80), nullable=False),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column("payment_method", sa.String(30), nullable=False),
        sa.Column("payment_reference", sa.String(160), nullable=False),
        sa.Column("receipt_file", sa.String(60), nullable=False),
        sa.Column("status", sa.String(12), nullable=False, server_default="pending"),
        sa.Column("status_note", sa.String(500), nullable=False, server_default=""),
        sa.Column("courier", sa.String(80), nullable=False, server_default=""),
        sa.Column("tracking_number", sa.String(80), nullable=False, server_default=""),
        sa.Column("affiliate_id", sa.Uuid(), sa.ForeignKey("affiliates.id"), nullable=True),
        _money("commission_amount", server_default="0"),
        _time("confirmed_at"),
        _time("shipped_at"),
        _time("delivered_at"),
        _time("closed_at"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_product_orders_number", "product_orders", ["number"], unique=True)
    for column in ("product_id", "phone_key", "payment_reference", "status", "affiliate_id"):
        op.create_index(f"ix_product_orders_{column}", "product_orders", [column])


def downgrade() -> None:
    op.drop_table("product_orders")
