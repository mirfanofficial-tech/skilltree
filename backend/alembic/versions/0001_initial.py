"""initial schema

Revision ID: 0001_initial
Revises: None
Create Date: 2026-01-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0001_initial"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _id() -> sa.Column:
    return sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True)


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "users",
        _id(),
        *_timestamps(),
        sa.Column("full_name", sa.String(120), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("phone", sa.String(32), nullable=True),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column(
            "role",
            sa.Enum("student", "affiliate", "admin", name="user_role", native_enum=False),
            nullable=False,
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("email_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_role", "users", ["role"])

    op.create_table(
        "courses",
        _id(),
        *_timestamps(),
        sa.Column("title", sa.String(180), nullable=False),
        sa.Column("slug", sa.String(200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("thumbnail_url", sa.String(500), nullable=True),
        sa.Column("category", sa.String(80), nullable=False, server_default="General"),
        sa.Column("level", sa.String(20), nullable=False, server_default="beginner"),
        sa.Column("instructor", sa.String(120), nullable=False, server_default="SofSkills"),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_published", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_index("ix_courses_slug", "courses", ["slug"], unique=True)
    op.create_index("ix_courses_is_published", "courses", ["is_published"])

    op.create_table(
        "lessons",
        _id(),
        *_timestamps(),
        sa.Column("course_id", sa.Uuid(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(180), nullable=False),
        sa.Column("video_url", sa.String(500), nullable=True),
        sa.Column("duration_sec", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("is_preview", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.UniqueConstraint("course_id", "position", name="uq_lesson_course_position"),
    )
    op.create_index("ix_lessons_course_id", "lessons", ["course_id"])

    op.create_table(
        "packages",
        _id(),
        *_timestamps(),
        sa.Column("name", sa.String(180), nullable=False),
        sa.Column("slug", sa.String(200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("price", sa.Numeric(12, 2), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False, server_default="PKR"),
        sa.Column("commission_rate", sa.Numeric(5, 2), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("featured", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
    )
    op.create_index("ix_packages_slug", "packages", ["slug"], unique=True)
    op.create_index("ix_packages_is_active", "packages", ["is_active"])

    op.create_table(
        "package_courses",
        sa.Column("package_id", sa.Uuid(as_uuid=True), sa.ForeignKey("packages.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("course_id", sa.Uuid(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), primary_key=True),
    )
    op.create_index("ix_package_courses_package_id", "package_courses", ["package_id"])
    op.create_index("ix_package_courses_course_id", "package_courses", ["course_id"])

    op.create_table(
        "affiliates",
        _id(),
        *_timestamps(),
        sa.Column("user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("referral_code", sa.String(40), nullable=False),
        sa.Column(
            "status",
            sa.Enum("pending", "active", "suspended", name="affiliate_status", native_enum=False),
            nullable=False,
        ),
    )
    op.create_index("ix_affiliates_user_id", "affiliates", ["user_id"], unique=True)
    op.create_index("ix_affiliates_referral_code", "affiliates", ["referral_code"], unique=True)
    op.create_index("ix_affiliates_status", "affiliates", ["status"])

    op.create_table(
        "orders",
        _id(),
        *_timestamps(),
        sa.Column("user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("package_id", sa.Uuid(as_uuid=True), sa.ForeignKey("packages.id"), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column(
            "status",
            sa.Enum("pending", "paid", "failed", "refunded", name="order_status", native_enum=False),
            nullable=False,
        ),
        sa.Column("affiliate_id", sa.Uuid(as_uuid=True), sa.ForeignKey("affiliates.id"), nullable=True),
        sa.Column("commission_rate_snapshot", sa.Numeric(5, 2), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("refunded_at", sa.DateTime(timezone=True), nullable=True),
    )
    for column in ("user_id", "package_id", "affiliate_id", "status"):
        op.create_index(f"ix_orders_{column}", "orders", [column])

    op.create_table(
        "payments",
        _id(),
        *_timestamps(),
        sa.Column("order_id", sa.Uuid(as_uuid=True), sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False),
        sa.Column("method", sa.String(40), nullable=False),
        sa.Column("gateway_ref", sa.String(160), nullable=True),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column(
            "status",
            sa.Enum("pending", "paid", "failed", name="payment_status", native_enum=False),
            nullable=False,
        ),
        sa.Column("proof_url", sa.String(500), nullable=True),
    )
    op.create_index("ix_payments_order_id", "payments", ["order_id"])
    op.create_index("ix_payments_gateway_ref", "payments", ["gateway_ref"], unique=True)
    op.create_index("ix_payments_status", "payments", ["status"])

    op.create_table(
        "enrollments",
        _id(),
        *_timestamps(),
        sa.Column("user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("course_id", sa.Uuid(as_uuid=True), sa.ForeignKey("courses.id"), nullable=False),
        sa.Column("order_id", sa.Uuid(as_uuid=True), sa.ForeignKey("orders.id"), nullable=False),
        sa.Column("granted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("user_id", "course_id", name="uq_enrollment_user_course"),
    )
    for column in ("user_id", "course_id", "order_id", "is_active"):
        op.create_index(f"ix_enrollments_{column}", "enrollments", [column])

    op.create_table(
        "lesson_progress",
        _id(),
        *_timestamps(),
        sa.Column("user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_id", sa.Uuid(as_uuid=True), sa.ForeignKey("lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("completed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("user_id", "lesson_id", name="uq_progress_user_lesson"),
    )
    for column in ("user_id", "lesson_id", "completed"):
        op.create_index(f"ix_lesson_progress_{column}", "lesson_progress", [column])

    op.create_table(
        "referral_clicks",
        _id(),
        *_timestamps(),
        sa.Column("affiliate_id", sa.Uuid(as_uuid=True), sa.ForeignKey("affiliates.id", ondelete="CASCADE"), nullable=False),
        sa.Column("ip_hash", sa.String(64), nullable=True),
        sa.Column("user_agent", sa.String(500), nullable=True),
    )
    op.create_index("ix_referral_clicks_affiliate_id", "referral_clicks", ["affiliate_id"])

    op.create_table(
        "commissions",
        _id(),
        *_timestamps(),
        sa.Column("affiliate_id", sa.Uuid(as_uuid=True), sa.ForeignKey("affiliates.id"), nullable=False),
        sa.Column("order_id", sa.Uuid(as_uuid=True), sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("rate_snapshot", sa.Numeric(5, 2), nullable=False),
        sa.Column(
            "status",
            sa.Enum("pending", "approved", "paid", "reversed", name="commission_status", native_enum=False),
            nullable=False,
        ),
        sa.Column("approve_after", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_commissions_affiliate_id", "commissions", ["affiliate_id"])
    op.create_index("ix_commissions_order_id", "commissions", ["order_id"], unique=True)
    op.create_index("ix_commissions_status", "commissions", ["status"])

    op.create_table(
        "payout_requests",
        _id(),
        *_timestamps(),
        sa.Column("affiliate_id", sa.Uuid(as_uuid=True), sa.ForeignKey("affiliates.id"), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("method", sa.String(60), nullable=False),
        sa.Column("account_details", sa.Text(), nullable=False),
        sa.Column(
            "status",
            sa.Enum("requested", "approved", "rejected", "paid", name="payout_status", native_enum=False),
            nullable=False,
        ),
        sa.Column("admin_note", sa.Text(), nullable=True),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_payout_requests_affiliate_id", "payout_requests", ["affiliate_id"])
    op.create_index("ix_payout_requests_status", "payout_requests", ["status"])

    op.create_table(
        "settings",
        _id(),
        *_timestamps(),
        sa.Column("key", sa.String(80), nullable=False),
        sa.Column("value", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    )
    op.create_index("ix_settings_key", "settings", ["key"], unique=True)

    op.create_table(
        "audit_logs",
        _id(),
        *_timestamps(),
        sa.Column("admin_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("action", sa.String(80), nullable=False),
        sa.Column("entity", sa.String(80), nullable=False),
        sa.Column("entity_id", sa.String(80), nullable=True),
        sa.Column("details", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    )
    for column in ("admin_id", "action", "entity", "entity_id"):
        op.create_index(f"ix_audit_logs_{column}", "audit_logs", [column])


def downgrade() -> None:
    for table in [
        "audit_logs",
        "settings",
        "payout_requests",
        "commissions",
        "referral_clicks",
        "affiliates",
        "lesson_progress",
        "enrollments",
        "payments",
        "orders",
        "package_courses",
        "packages",
        "lessons",
        "courses",
        "users",
    ]:
        op.drop_table(table)
