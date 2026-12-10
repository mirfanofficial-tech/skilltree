"""let commissions and clicks belong to products

Revision ID: 0013_product_commissions
Revises: 0012_product_orders
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0013_product_commissions"
down_revision: str | None = "0012_product_orders"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    if "product_order_id" not in _columns("commissions"):
        op.alter_column("commissions", "order_id", existing_type=sa.Uuid(), nullable=True)
        op.add_column("commissions", sa.Column("product_order_id", sa.Uuid(), nullable=True))
        op.create_foreign_key(
            "fk_commissions_product_order",
            "commissions",
            "product_orders",
            ["product_order_id"],
            ["id"],
            ondelete="CASCADE",
        )
        op.create_index("ix_commissions_product_order_id", "commissions", ["product_order_id"], unique=True)
        # Exactly one kind of sale behind every commission.
        op.create_check_constraint(
            "ck_commissions_one_sale", "commissions", "(order_id IS NULL) <> (product_order_id IS NULL)"
        )
        # Orders confirmed before this change still owe their affiliate.
        op.execute(
            """
            INSERT INTO commissions (id, affiliate_id, product_order_id, amount, paid_amount,
                                     rate_snapshot, status, approve_after, created_at, updated_at)
            SELECT gen_random_uuid(), affiliate_id, id, commission_amount, 0,
                   LEAST(ROUND(commission_amount * 100 / (unit_price * quantity), 2), 100), 'pending',
                   COALESCE(delivered_at, confirmed_at) + INTERVAL '14 days', now(), now()
            FROM product_orders
            WHERE affiliate_id IS NOT NULL AND commission_amount > 0
              AND status IN ('confirmed', 'shipped', 'delivered')
            """
        )

    if "product_id" not in _columns("referral_clicks"):
        op.add_column("referral_clicks", sa.Column("product_id", sa.Uuid(), nullable=True))
        op.create_foreign_key(
            "fk_referral_clicks_product",
            "referral_clicks",
            "products",
            ["product_id"],
            ["id"],
            ondelete="SET NULL",
        )
        op.create_index("ix_referral_clicks_product_id", "referral_clicks", ["product_id"])


def downgrade() -> None:
    op.drop_column("referral_clicks", "product_id")
    op.execute("DELETE FROM commissions WHERE order_id IS NULL")
    op.drop_constraint("ck_commissions_one_sale", "commissions", type_="check")
    op.drop_column("commissions", "product_order_id")
    op.alter_column("commissions", "order_id", existing_type=sa.Uuid(), nullable=False)
