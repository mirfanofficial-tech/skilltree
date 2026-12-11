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

# SQLite cannot alter a column or add a constraint in place, so the SQLite path
# rebuilds the tables through batch mode and uses SQLite's own UUID/date helpers.
_SQLITE_BACKFILL = """
    INSERT INTO commissions (id, affiliate_id, product_order_id, amount, paid_amount,
                             rate_snapshot, status, approve_after, created_at, updated_at)
    SELECT lower(hex(randomblob(16))), affiliate_id, id, commission_amount, 0,
           CASE WHEN unit_price * quantity > 0
                THEN min(round(commission_amount * 100 / (unit_price * quantity), 2), 100)
                ELSE 0 END,
           'pending',
           datetime(COALESCE(delivered_at, confirmed_at), '+14 days'),
           CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    FROM product_orders
    WHERE affiliate_id IS NOT NULL AND commission_amount > 0
      AND status IN ('confirmed', 'shipped', 'delivered')
"""

_POSTGRES_BACKFILL = """
    INSERT INTO commissions (id, affiliate_id, product_order_id, amount, paid_amount,
                             rate_snapshot, status, approve_after, created_at, updated_at)
    SELECT gen_random_uuid(), affiliate_id, id, commission_amount, 0,
           LEAST(ROUND(commission_amount * 100 / (unit_price * quantity), 2), 100), 'pending',
           COALESCE(delivered_at, confirmed_at) + INTERVAL '14 days', now(), now()
    FROM product_orders
    WHERE affiliate_id IS NOT NULL AND commission_amount > 0
      AND status IN ('confirmed', 'shipped', 'delivered')
"""


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def _is_sqlite() -> bool:
    return op.get_bind().dialect.name == "sqlite"


def upgrade() -> None:
    if "product_order_id" not in _columns("commissions"):
        if _is_sqlite():
            with op.batch_alter_table("commissions") as batch:
                batch.alter_column("order_id", existing_type=sa.Uuid(), nullable=True)
                batch.add_column(sa.Column("product_order_id", sa.Uuid(), nullable=True))
                batch.create_foreign_key(
                    "fk_commissions_product_order",
                    "product_orders",
                    ["product_order_id"],
                    ["id"],
                    ondelete="CASCADE",
                )
                # Exactly one kind of sale behind every commission.
                batch.create_check_constraint(
                    "ck_commissions_one_sale", "(order_id IS NULL) <> (product_order_id IS NULL)"
                )
        else:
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
            # Exactly one kind of sale behind every commission.
            op.create_check_constraint(
                "ck_commissions_one_sale", "commissions", "(order_id IS NULL) <> (product_order_id IS NULL)"
            )
        op.create_index("ix_commissions_product_order_id", "commissions", ["product_order_id"], unique=True)
        # Orders confirmed before this change still owe their affiliate.
        op.execute(_SQLITE_BACKFILL if _is_sqlite() else _POSTGRES_BACKFILL)

    if "product_id" not in _columns("referral_clicks"):
        if _is_sqlite():
            with op.batch_alter_table("referral_clicks") as batch:
                batch.add_column(sa.Column("product_id", sa.Uuid(), nullable=True))
                batch.create_foreign_key(
                    "fk_referral_clicks_product",
                    "products",
                    ["product_id"],
                    ["id"],
                    ondelete="SET NULL",
                )
        else:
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
    op.drop_index("ix_referral_clicks_product_id", table_name="referral_clicks")
    if _is_sqlite():
        with op.batch_alter_table("referral_clicks") as batch:
            batch.drop_column("product_id")
        op.execute("DELETE FROM commissions WHERE order_id IS NULL")
        op.drop_index("ix_commissions_product_order_id", table_name="commissions")
        # SQLite does not reflect check constraints, so the batch rebuild below
        # recreates the table without needing to drop it by name.
        with op.batch_alter_table("commissions") as batch:
            batch.drop_column("product_order_id")
            batch.alter_column("order_id", existing_type=sa.Uuid(), nullable=False)
    else:
        op.drop_column("referral_clicks", "product_id")
        op.execute("DELETE FROM commissions WHERE order_id IS NULL")
        op.drop_constraint("ck_commissions_one_sale", "commissions", type_="check")
        op.drop_column("commissions", "product_order_id")
        op.alter_column("commissions", "order_id", existing_type=sa.Uuid(), nullable=False)
