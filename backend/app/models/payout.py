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


class PayoutStatus(str, Enum):
    REQUESTED = "requested"
    APPROVED = "approved"
    REJECTED = "rejected"
    PAID = "paid"


payout_status_enum = SAEnum(
    PayoutStatus,
    name="payout_status",
    native_enum=False,
    values_callable=lambda enum_cls: [member.value for member in enum_cls],
)


class PayoutRequest(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "payout_requests"

    affiliate_id: Mapped[UUID] = mapped_column(ForeignKey("affiliates.id"), index=True, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    method: Mapped[str] = mapped_column(String(60), nullable=False)
    account_details: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[PayoutStatus] = mapped_column(
        payout_status_enum, default=PayoutStatus.REQUESTED, index=True
    )
    admin_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    affiliate: Mapped[Affiliate] = relationship("Affiliate", back_populates="payout_requests")
