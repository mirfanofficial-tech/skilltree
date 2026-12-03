from __future__ import annotations

from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.affiliate import Affiliate


class RankTier(UUIDMixin, TimestampMixin, Base):
    """An admin-managed affiliate rank, earned by personal sales volume."""

    __tablename__ = "rank_tiers"

    name: Mapped[str] = mapped_column(String(80), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    # Minimum personal sales (paid order value) required to reach this rank.
    min_sales: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=Decimal("0.00"), nullable=False, index=True
    )
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)

    affiliates: Mapped[list[Affiliate]] = relationship("Affiliate", back_populates="rank")
