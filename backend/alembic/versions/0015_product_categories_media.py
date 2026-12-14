"""give products real categories, and videos

Revision ID: 0015_product_categories_media
Revises: 0014_order_warnings
Create Date: 2026-12-14
"""

from collections.abc import Sequence
from uuid import uuid4

import sqlalchemy as sa

from alembic import op

revision: str = "0015_product_categories_media"
down_revision: str | None = "0014_order_warnings"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

categories = sa.table("product_categories", sa.column("id", sa.Uuid()), sa.column("name", sa.String()))
products = sa.table("products", sa.column("category", sa.String()), sa.column("category_id", sa.Uuid()))


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    if not sa.inspect(bind).has_table("product_categories"):
        op.create_table(
            "product_categories",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("name", sa.String(80), nullable=False, unique=True),
            sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    columns = _columns("products")
    if "videos" not in columns:
        op.add_column("products", sa.Column("videos", sa.JSON(), nullable=False, server_default="[]"))
    if "category_id" not in columns:
        # Batch mode, because SQLite cannot add a foreign key to an existing table.
        with op.batch_alter_table("products") as batch:
            batch.add_column(sa.Column("category_id", sa.Uuid(), nullable=True))
            batch.create_foreign_key(
                "fk_products_category", "product_categories", ["category_id"], ["id"], ondelete="SET NULL"
            )
        op.create_index("ix_products_category_id", "products", ["category_id"])

    if "category" in columns:
        # Names typed on products become categories; spelling that differs only in case is one.
        made: dict[str, object] = {}
        for typed in bind.execute(sa.select(products.c.category).distinct().order_by(products.c.category)).scalars():
            name = typed.strip()
            if not name:
                continue
            key = name.lower()
            if key not in made:
                made[key] = uuid4()
                bind.execute(categories.insert().values(id=made[key], name=name))
            bind.execute(products.update().where(products.c.category == typed).values(category_id=made[key]))
        op.drop_index("ix_products_category", "products")
        with op.batch_alter_table("products") as batch:
            batch.drop_column("category")


def downgrade() -> None:
    op.add_column("products", sa.Column("category", sa.String(80), nullable=False, server_default=""))
    op.create_index("ix_products_category", "products", ["category"])
    op.execute(
        "UPDATE products SET category = COALESCE("
        "(SELECT name FROM product_categories WHERE product_categories.id = products.category_id), '')"
    )
    op.drop_index("ix_products_category_id", "products")
    with op.batch_alter_table("products") as batch:
        batch.drop_column("category_id")
        batch.drop_column("videos")
    op.drop_table("product_categories")
