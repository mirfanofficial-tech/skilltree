"""Physical products that affiliates can sell for a commission."""

from __future__ import annotations

from decimal import Decimal
from uuid import UUID

from sqlalchemy import JSON, Boolean, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin


class ProductCategory(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "product_categories"

    name: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    # Lower numbers are listed first in the shop.
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class Product(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "products"

    name: Mapped[str] = mapped_column(String(180), nullable=False)
    # Affiliates share links built from this, so it never changes after creation.
    slug: Mapped[str] = mapped_column(String(200), unique=True, index=True, nullable=False)
    category_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("product_categories.id", ondelete="SET NULL"), index=True, nullable=True
    )
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    return_policy: Mapped[str] = mapped_column(Text, default="", nullable=False)
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    delivery_fee: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    stock: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    # "percent" of the price, or a "fixed" amount for each unit sold.
    commission_type: Mapped[str] = mapped_column(String(10), default="percent", nullable=False)
    commission_value: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    # Each entry is an https link, or the name of an uploaded file. The first image is the cover.
    images: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    videos: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)

    category: Mapped[ProductCategory | None] = relationship(ProductCategory, lazy="selectin")
