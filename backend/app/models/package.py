from __future__ import annotations

from decimal import Decimal
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import Boolean, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.course import Course
    from app.models.order import Order


class Package(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "packages"

    name: Mapped[str] = mapped_column(String(180), nullable=False)
    slug: Mapped[str] = mapped_column(String(200), unique=True, index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default="PKR", nullable=False)
    # Percentage, e.g. 20.00 means 20% of the order amount.
    commission_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    # Whether this package participates in the network-marketing programme.
    network_marketing: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    # Team commission percentage, e.g. 5.00 means 5% paid to the upline team.
    team_commission_rate: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), default=Decimal("0.00"), nullable=False
    )
    # An https link, or the name of a picture uploaded in Admin (same store as course thumbnails).
    thumbnail_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)
    featured: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    course_links: Mapped[list[PackageCourse]] = relationship(
        "PackageCourse", back_populates="package", cascade="all, delete-orphan"
    )
    orders: Mapped[list[Order]] = relationship("Order", back_populates="package")


class PackageCourse(Base):
    __tablename__ = "package_courses"
    __table_args__ = (UniqueConstraint("package_id", "course_id", name="uq_package_course"),)

    package_id: Mapped[UUID] = mapped_column(
        ForeignKey("packages.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    course_id: Mapped[UUID] = mapped_column(
        ForeignKey("courses.id", ondelete="CASCADE"), primary_key=True, index=True
    )

    package: Mapped[Package] = relationship("Package", back_populates="course_links")
    course: Mapped[Course] = relationship("Course", back_populates="package_links")
