"""add admin roles and the super administrator flag

Everyone who was already an administrator becomes a super administrator, so no
existing account loses access.

Revision ID: 0008_admin_roles
Revises: 0007_kyc
Create Date: 2026-12-03
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0008_admin_roles"
down_revision: str | None = "0007_kyc"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if not inspector.has_table("admin_roles"):
        op.create_table(
            "admin_roles",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
            sa.Column("name", sa.String(80), nullable=False, unique=True),
            sa.Column("description", sa.String(300), nullable=False, server_default=""),
            sa.Column("permissions", sa.JSON(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    columns = {column["name"] for column in inspector.get_columns("users")}
    if "is_super_admin" not in columns:
        with op.batch_alter_table("users") as batch:
            batch.add_column(sa.Column("is_super_admin", sa.Boolean(), nullable=False, server_default=sa.false()))
            batch.add_column(sa.Column("admin_role_id", sa.Uuid(as_uuid=True), nullable=True))
            batch.create_foreign_key(
                "fk_users_admin_role_id", "admin_roles", ["admin_role_id"], ["id"], ondelete="SET NULL"
            )
        users = sa.table("users", sa.column("role", sa.String()), sa.column("is_super_admin", sa.Boolean()))
        op.execute(users.update().where(users.c.role == "admin").values(is_super_admin=True))


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_constraint("fk_users_admin_role_id", type_="foreignkey")
        batch.drop_column("admin_role_id")
        batch.drop_column("is_super_admin")
    op.drop_table("admin_roles")
