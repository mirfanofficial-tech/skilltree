"""discount codes for package orders

Revision ID: 0021_discount_codes
Revises: 0020_package_thumbnail
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0021_discount_codes"
down_revision: str | None = "0020_package_thumbnail"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if not inspector.has_table("discount_codes"):
        op.create_table(
            "discount_codes",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("code", sa.String(40), nullable=False),
            sa.Column("kind", sa.String(10), nullable=False, server_default="percent"),
            sa.Column("value", sa.Numeric(12, 2), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("max_uses", sa.Integer(), nullable=True),
            sa.Column("used_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("package_id", sa.Uuid(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_discount_codes_code", "discount_codes", ["code"], unique=True)
    columns = {column["name"] for column in inspector.get_columns("orders")}
    with op.batch_alter_table("orders") as batch:
        if "discount_code" not in columns:
            batch.add_column(sa.Column("discount_code", sa.String(40), nullable=True))
        if "discount_amount" not in columns:
            batch.add_column(sa.Column("discount_amount", sa.Numeric(12, 2), nullable=False, server_default="0"))


def downgrade() -> None:
    with op.batch_alter_table("orders") as batch:
        batch.drop_column("discount_amount")
        batch.drop_column("discount_code")
    op.drop_table("discount_codes")
