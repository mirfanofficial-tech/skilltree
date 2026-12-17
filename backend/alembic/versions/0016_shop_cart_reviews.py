"""let a shop order hold several products, and let buyers review products

Revision ID: 0016_shop_cart_reviews
Revises: 0015_product_categories_media
Create Date: 2026-12-17
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0016_shop_cart_reviews"
down_revision: str | None = "0015_product_categories_media"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _money(name: str) -> sa.Column:
    return sa.Column(name, sa.Numeric(12, 2), nullable=False, server_default="0")


def _stamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    ]


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not inspector.has_table("product_order_items"):
        op.create_table(
            "product_order_items",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("order_id", sa.Uuid(), sa.ForeignKey("product_orders.id", ondelete="CASCADE"), nullable=False),
            sa.Column("product_id", sa.Uuid(), sa.ForeignKey("products.id", ondelete="SET NULL"), nullable=True),
            sa.Column("product_name", sa.String(180), nullable=False),
            sa.Column("unit_price", sa.Numeric(12, 2), nullable=False),
            sa.Column("quantity", sa.Integer(), nullable=False),
            _money("commission_amount"),
        )
        op.create_index("ix_product_order_items_order_id", "product_order_items", ["order_id"])
        op.create_index("ix_product_order_items_product_id", "product_order_items", ["product_id"])

    if not inspector.has_table("product_reviews"):
        op.create_table(
            "product_reviews",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("product_id", sa.Uuid(), sa.ForeignKey("products.id", ondelete="CASCADE"), nullable=False),
            sa.Column("order_id", sa.Uuid(), sa.ForeignKey("product_orders.id", ondelete="CASCADE"), nullable=False),
            sa.Column("reviewer", sa.String(60), nullable=False),
            sa.Column("rating", sa.Integer(), nullable=False),
            sa.Column("comment", sa.String(1000), nullable=False, server_default=""),
            sa.Column("is_hidden", sa.Boolean(), nullable=False, server_default=sa.false()),
            *_stamps(),
            sa.UniqueConstraint("order_id", "product_id", name="uq_product_review_order_product"),
        )
        op.create_index("ix_product_reviews_product_id", "product_reviews", ["product_id"])
        op.create_index("ix_product_reviews_order_id", "product_reviews", ["order_id"])
        op.create_index("ix_product_reviews_is_hidden", "product_reviews", ["is_hidden"])

    columns = {column["name"] for column in sa.inspect(bind).get_columns("product_orders")}
    if "goods_total" in columns:
        return
    op.add_column("product_orders", sa.Column("goods_total", sa.Numeric(12, 2), nullable=False, server_default="0"))

    # Every order so far is one product: its line becomes the order's only item.
    new_id = "lower(hex(randomblob(16)))" if bind.dialect.name == "sqlite" else "gen_random_uuid()"
    op.execute(
        f"""
        INSERT INTO product_order_items (id, order_id, product_id, product_name, unit_price, quantity, commission_amount)
        SELECT {new_id}, id, product_id, product_name, unit_price, quantity, commission_amount
        FROM product_orders
        """
    )
    op.execute("UPDATE product_orders SET goods_total = unit_price * quantity")

    op.drop_index("ix_product_orders_product_id", "product_orders")
    # Batch mode, because SQLite cannot drop a column that carries a foreign key.
    with op.batch_alter_table("product_orders") as batch:
        batch.drop_column("product_id")
        batch.drop_column("unit_price")


def downgrade() -> None:
    with op.batch_alter_table("product_orders") as batch:
        batch.add_column(sa.Column("product_id", sa.Uuid(), nullable=True))
        batch.add_column(sa.Column("unit_price", sa.Numeric(12, 2), nullable=False, server_default="0"))
        batch.create_foreign_key("fk_product_orders_product", "products", ["product_id"], ["id"], ondelete="SET NULL")
    op.create_index("ix_product_orders_product_id", "product_orders", ["product_id"])
    # An order of several products goes back to showing its first product only.
    op.execute(
        """
        UPDATE product_orders SET
          product_id = (SELECT i.product_id FROM product_order_items i WHERE i.order_id = product_orders.id
                        ORDER BY i.product_name LIMIT 1),
          unit_price = COALESCE((SELECT i.unit_price FROM product_order_items i WHERE i.order_id = product_orders.id
                        ORDER BY i.product_name LIMIT 1), 0)
        """
    )
    with op.batch_alter_table("product_orders") as batch:
        batch.drop_column("goods_total")
    op.drop_table("product_reviews")
    op.drop_table("product_order_items")
