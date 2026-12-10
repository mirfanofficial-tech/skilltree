from __future__ import annotations

from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.affiliate import Affiliate


class ReferralClick(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "referral_clicks"

    affiliate_id: Mapped[UUID] = mapped_column(
        ForeignKey("affiliates.id", ondelete="CASCADE"), index=True, nullable=False
    )
    # Set when the shared link pointed at a product.
    product_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("products.id", ondelete="SET NULL"), index=True, nullable=True
    )
    ip_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(500), nullable=True)

    affiliate: Mapped[Affiliate] = relationship("Affiliate", back_populates="referral_clicks")
