from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from enum import Enum
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, Numeric, String, Text
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.affiliate import Affiliate
    from app.models.commission import Commission
    from app.models.enrollment import Enrollment
    from app.models.package import Package
    from app.models.payment import Payment
    from app.models.user import User


class OrderStatus(str, Enum):
    PENDING = "pending"
    PAID = "paid"
    FAILED = "failed"
    REFUNDED = "refunded"


order_status_enum = SAEnum(
    OrderStatus,
    name="order_status",
    native_enum=False,
    values_callable=lambda enum_cls: [member.value for member in enum_cls],
)


class Order(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "orders"

    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True, nullable=False)
    package_id: Mapped[UUID] = mapped_column(ForeignKey("packages.id"), index=True, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    status: Mapped[OrderStatus] = mapped_column(order_status_enum, default=OrderStatus.PENDING, index=True)
    affiliate_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("affiliates.id"), index=True, nullable=True
    )
    commission_rate_snapshot: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    # The code used and what it took off; amount is already the discounted total.
    discount_code: Mapped[str | None] = mapped_column(String(40), nullable=True)
    discount_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    refunded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship("User", foreign_keys=[user_id], back_populates="orders")
    affiliate: Mapped[Affiliate | None] = relationship(
        "Affiliate", foreign_keys=[affiliate_id], back_populates="referred_orders"
    )
    package: Mapped[Package] = relationship("Package", back_populates="orders")
    payments: Mapped[list[Payment]] = relationship("Payment", back_populates="order")
    enrollments: Mapped[list[Enrollment]] = relationship("Enrollment", back_populates="order")
    commission: Mapped[Commission | None] = relationship(
        "Commission", back_populates="order", uselist=False, cascade="all, delete-orphan"
    )
