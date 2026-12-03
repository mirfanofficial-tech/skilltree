"""add affiliate ranks and package marketing columns

Databases built by ``Base.metadata.create_all`` (the seed script) or patched by
the one-off ``scripts/migrate_*.py`` files may already have some of these
objects, so each step is applied only when it is missing.

Revision ID: 0003_ranks_package_marketing
Revises: 0002_commission_paid_amount
Create Date: 2026-12-03
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0003_ranks_package_marketing"
down_revision: str | None = "0002_commission_paid_amount"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def _indexes(table: str) -> set[str | None]:
    return {index["name"] for index in sa.inspect(op.get_bind()).get_indexes(table)}


def _create_index(name: str, table: str, column: str, unique: bool = False) -> None:
    if name not in _indexes(table):
        op.create_index(name, table, [column], unique=unique)


def upgrade() -> None:
    if not sa.inspect(op.get_bind()).has_table("rank_tiers"):
        op.create_table(
            "rank_tiers",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("name", sa.String(80), nullable=False),
            sa.Column("slug", sa.String(100), nullable=False),
            sa.Column("min_sales", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        )
    _create_index("ix_rank_tiers_slug", "rank_tiers", "slug", unique=True)
    _create_index("ix_rank_tiers_min_sales", "rank_tiers", "min_sales")
    _create_index("ix_rank_tiers_is_active", "rank_tiers", "is_active")

    existing = _columns("affiliates")
    # Batch mode lets SQLite add the foreign key by rebuilding the table.
    with op.batch_alter_table("affiliates") as batch:
        if "total_sales" not in existing:
            batch.add_column(sa.Column("total_sales", sa.Numeric(12, 2), nullable=False, server_default="0.00"))
        if "rank_id" not in existing:
            batch.add_column(sa.Column("rank_id", sa.Uuid(as_uuid=True), nullable=True))
            batch.create_foreign_key(
                "fk_affiliates_rank_id", "rank_tiers", ["rank_id"], ["id"], ondelete="SET NULL"
            )
        if "rank_updated_at" not in existing:
            batch.add_column(sa.Column("rank_updated_at", sa.DateTime(timezone=True), nullable=True))
    _create_index("ix_affiliates_rank_id", "affiliates", "rank_id")

    existing = _columns("packages")
    if "network_marketing" not in existing:
        op.add_column(
            "packages",
            sa.Column("network_marketing", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
    if "team_commission_rate" not in existing:
        op.add_column(
            "packages",
            sa.Column("team_commission_rate", sa.Numeric(5, 2), nullable=False, server_default="0.00"),
        )
    _create_index("ix_packages_featured", "packages", "featured")


def downgrade() -> None:
    op.drop_index("ix_packages_featured", table_name="packages")
    op.drop_column("packages", "team_commission_rate")
    op.drop_column("packages", "network_marketing")
    op.drop_index("ix_affiliates_rank_id", table_name="affiliates")
    with op.batch_alter_table("affiliates") as batch:
        batch.drop_column("rank_updated_at")
        batch.drop_column("rank_id")
        batch.drop_column("total_sales")
    op.drop_table("rank_tiers")
