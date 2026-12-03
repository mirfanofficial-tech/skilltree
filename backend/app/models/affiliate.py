from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from enum import Enum
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import DateTime, Numeric
from sqlalchemy import Enum as SAEnum
from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.commission import Commission
    from app.models.order import Order
    from app.models.payout import PayoutRequest
    from app.models.rank import RankTier
    from app.models.referral_click import ReferralClick
    from app.models.user import User


class AffiliateStatus(str, Enum):
    PENDING = "pending"
    ACTIVE = "active"
    SUSPENDED = "suspended"


affiliate_status_enum = SAEnum(
    AffiliateStatus,
    name="affiliate_status",
    native_enum=False,
    values_callable=lambda enum_cls: [member.value for member in enum_cls],
)


class Affiliate(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "affiliates"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    referral_code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    status: Mapped[AffiliateStatus] = mapped_column(
        affiliate_status_enum, default=AffiliateStatus.PENDING, index=True
    )
    # Cached personal sales volume and rank, refreshed when an order is paid/refunded.
    total_sales: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=Decimal("0.00"), nullable=False
    )
    rank_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("rank_tiers.id", ondelete="SET NULL"), index=True, nullable=True
    )
    rank_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    user: Mapped[User] = relationship("User", back_populates="affiliate")
    rank: Mapped[RankTier | None] = relationship("RankTier", back_populates="affiliates")
    referral_clicks: Mapped[list[ReferralClick]] = relationship(
        "ReferralClick", back_populates="affiliate", cascade="all, delete-orphan"
    )
    referred_orders: Mapped[list[Order]] = relationship("Order", back_populates="affiliate")
    commissions: Mapped[list[Commission]] = relationship("Commission", back_populates="affiliate")
    payout_requests: Mapped[list[PayoutRequest]] = relationship("PayoutRequest", back_populates="affiliate")
