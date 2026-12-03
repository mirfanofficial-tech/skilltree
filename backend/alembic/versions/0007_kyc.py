"""add KYC submissions

Revision ID: 0007_kyc
Revises: 0006_user_avatar
Create Date: 2026-12-03
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0007_kyc"
down_revision: str | None = "0006_user_avatar"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    if sa.inspect(op.get_bind()).has_table("kyc_submissions"):
        return
    op.create_table(
        "kyc_submissions",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("details", sa.Text(), nullable=False),
        sa.Column("id_number_hash", sa.String(64), nullable=False),
        sa.Column("id_front", sa.Text(), nullable=False),
        sa.Column("id_back", sa.Text(), nullable=False),
        sa.Column("selfie", sa.Text(), nullable=False),
        sa.Column("admin_note", sa.String(500), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_kyc_submissions_user_id", "kyc_submissions", ["user_id"], unique=True)
    op.create_index("ix_kyc_submissions_status", "kyc_submissions", ["status"])
    op.create_index("ix_kyc_submissions_id_number_hash", "kyc_submissions", ["id_number_hash"])


def downgrade() -> None:
    op.drop_table("kyc_submissions")
