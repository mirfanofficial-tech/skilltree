"""Orders for physical products, placed by customers who need no account."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin


class ProductOrderItem(UUIDMixin, Base):
    """One product in an order, copied so later catalog edits never change the order."""

    __tablename__ = "product_order_items"

    order_id: Mapped[UUID] = mapped_column(
        ForeignKey("product_orders.id", ondelete="CASCADE"), index=True, nullable=False
    )
    product_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("products.id", ondelete="SET NULL"), index=True, nullable=True
    )
    product_name: Mapped[str] = mapped_column(String(180), nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    # What the affiliate earns on this line, fixed when the order is placed.
    commission_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)


class ProductOrder(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "product_orders"

    number: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)

    # A short description of the items, for lists. The items themselves are in ``items``.
    product_name: Mapped[str] = mapped_column(String(180), nullable=False)
    # Units across all items.
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    # Price of the items, before delivery.
    goods_total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    delivery_fee: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)

    customer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(32), nullable=False)
    # Last ten digits, so 0300… and +92300… are the same customer.
    phone_key: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    email: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    address: Mapped[str] = mapped_column(String(500), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    note: Mapped[str] = mapped_column(Text, default="", nullable=False)

    payment_method: Mapped[str] = mapped_column(String(30), nullable=False)
    payment_reference: Mapped[str] = mapped_column(String(160), index=True, nullable=False)
    receipt_file: Mapped[str] = mapped_column(String(60), nullable=False)
    # SHA-256 of the image, to spot one receipt sent with two orders.
    receipt_hash: Mapped[str] = mapped_column(String(64), default="", index=True, nullable=False)

    # pending, confirmed, shipped, delivered, rejected, cancelled or returned
    status: Mapped[str] = mapped_column(String(12), default="pending", index=True, nullable=False)
    # Why it was rejected, cancelled or returned; the customer sees this.
    status_note: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    courier: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    tracking_number: Mapped[str] = mapped_column(String(80), default="", nullable=False)

    affiliate_id: Mapped[UUID | None] = mapped_column(ForeignKey("affiliates.id"), index=True, nullable=True)
    # The buyer came through their own link, so nobody was credited.
    self_referral: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    # Fixed when the order is placed: the total of the items' commissions.
    commission_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)

    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    shipped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # When it was rejected, cancelled or returned.
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    items: Mapped[list[ProductOrderItem]] = relationship(
        ProductOrderItem, lazy="selectin", order_by=ProductOrderItem.product_name, cascade="all, delete-orphan"
    )


class ProductReview(UUIDMixin, TimestampMixin, Base):
    """A rating of a product: from a buyer's delivered order, or written by the admin."""

    __tablename__ = "product_reviews"
    __table_args__ = (UniqueConstraint("order_id", "product_id", name="uq_product_review_order_product"),)

    product_id: Mapped[UUID] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), index=True, nullable=False
    )
    # Empty for a review the admin wrote by hand.
    order_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("product_orders.id", ondelete="CASCADE"), index=True, nullable=True
    )
    # First name only; the full name and phone never appear in public.
    reviewer: Mapped[str] = mapped_column(String(60), nullable=False)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    comment: Mapped[str] = mapped_column(String(1000), default="", nullable=False)
    is_hidden: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
