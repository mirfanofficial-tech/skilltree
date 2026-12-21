from __future__ import annotations

from enum import Enum
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import Boolean, ForeignKey, String
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.affiliate import Affiliate
    from app.models.audit import AuditLog
    from app.models.enrollment import Enrollment
    from app.models.order import Order


class UserRole(str, Enum):
    STUDENT = "student"
    AFFILIATE = "affiliate"
    ADMIN = "admin"


user_role_enum = SAEnum(
    UserRole,
    name="user_role",
    native_enum=False,
    values_callable=lambda enum_cls: [member.value for member in enum_cls],
)


class User(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "users"

    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    # Super admins may do everything; other admins are limited to their role.
    is_super_admin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    admin_role_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("admin_roles.id", ondelete="SET NULL"), nullable=True
    )
    avatar_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # The affiliate whose link this person signed up through. Their package purchases earn that
    # affiliate a commission for good, whichever device or link they buy from.
    referred_by_affiliate_id: Mapped[UUID | None] = mapped_column(index=True, nullable=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(user_role_enum, default=UserRole.STUDENT, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    affiliate: Mapped[Affiliate | None] = relationship(
        "Affiliate", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    orders: Mapped[list[Order]] = relationship(
        "Order", foreign_keys="Order.user_id", back_populates="user"
    )
    enrollments: Mapped[list[Enrollment]] = relationship("Enrollment", back_populates="user")
    audit_logs: Mapped[list[AuditLog]] = relationship("AuditLog", back_populates="admin")

    def __repr__(self) -> str:
        return f"<User {self.email}>"
