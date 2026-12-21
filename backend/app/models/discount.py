"""Discount codes an admin creates; students enter one when they buy a package."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import Boolean, DateTime, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDMixin

DISCOUNT_KINDS = ("percent", "fixed")


class DiscountCode(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "discount_codes"

    code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    # "percent": value is a percentage of the package price. "fixed": value is an amount off.
    kind: Mapped[str] = mapped_column(String(10), default="percent", nullable=False)
    value: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    max_uses: Mapped[int | None] = mapped_column(Integer, nullable=True)
    used_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    # Limits the code to one package; empty means any package.
    package_id: Mapped[UUID | None] = mapped_column(nullable=True)
