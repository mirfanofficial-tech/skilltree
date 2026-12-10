from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from enum import Enum
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.affiliate import Affiliate
    from app.models.order import Order


class CommissionStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    PAID = "paid"
    REVERSED = "reversed"


commission_status_enum = SAEnum(
    CommissionStatus,
    name="commission_status",
    native_enum=False,
    values_callable=lambda enum_cls: [member.value for member in enum_cls],
)


class Commission(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "commissions"
    # Exactly one kind of sale behind every commission.
    __table_args__ = (
        CheckConstraint("(order_id IS NULL) <> (product_order_id IS NULL)", name="ck_commissions_one_sale"),
    )

    affiliate_id: Mapped[UUID] = mapped_column(ForeignKey("affiliates.id"), index=True, nullable=False)
    # A package order or a product order, never both.
    order_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"), unique=True, index=True, nullable=True
    )
    product_order_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("product_orders.id", ondelete="CASCADE"), unique=True, index=True, nullable=True
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    paid_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("0.00"), server_default="0.00"
    )
    rate_snapshot: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    status: Mapped[CommissionStatus] = mapped_column(
        commission_status_enum, default=CommissionStatus.PENDING, index=True
    )
    approve_after: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    affiliate: Mapped[Affiliate] = relationship("Affiliate", back_populates="commissions")
    order: Mapped[Order | None] = relationship("Order", back_populates="commission")
