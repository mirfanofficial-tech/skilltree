"""add admin-managed community links

The table starts with the five official channels. Their addresses are left
blank for an administrator to fill in.

Revision ID: 0005_community_links
Revises: 0004_site_content
Create Date: 2026-12-03
"""

from collections.abc import Sequence
from uuid import uuid4

import sqlalchemy as sa

from alembic import op

revision: str = "0005_community_links"
down_revision: str | None = "0004_site_content"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

LINKS = [
    ("whatsapp", "WhatsApp Channel"),
    ("whatsapp", "WhatsApp Community"),
    ("youtube", "YouTube"),
    ("tiktok", "TikTok"),
    ("instagram", "Instagram"),
]


def upgrade() -> None:
    bind = op.get_bind()
    if not sa.inspect(bind).has_table("community_links"):
        op.create_table(
            "community_links",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
            sa.Column("platform", sa.String(20), nullable=False),
            sa.Column("label", sa.String(80), nullable=False),
            sa.Column("url", sa.String(500), nullable=False, server_default=""),
            sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_community_links_is_active", "community_links", ["is_active"])

    table = sa.table(
        "community_links",
        sa.column("id", sa.Uuid(as_uuid=True)),
        sa.column("platform", sa.String()),
        sa.column("label", sa.String()),
        sa.column("url", sa.String()),
        sa.column("sort_order", sa.Integer()),
        sa.column("is_active", sa.Boolean()),
    )
    if bind.execute(sa.select(sa.func.count()).select_from(table)).scalar_one() == 0:
        op.bulk_insert(
            table,
            [
                {"id": uuid4(), "platform": platform, "label": label, "url": "", "sort_order": index, "is_active": True}
                for index, (platform, label) in enumerate(LINKS, 1)
            ],
        )


def downgrade() -> None:
    op.drop_table("community_links")
