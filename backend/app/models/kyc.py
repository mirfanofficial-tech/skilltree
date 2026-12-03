"""Identity verification, required before an affiliate can withdraw."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin
from app.models.user import User

KYC_PENDING = "pending"
KYC_APPROVED = "approved"
KYC_REJECTED = "rejected"


class KycSubmission(UUIDMixin, TimestampMixin, Base):
    """One per user. Personal details and document images are stored encrypted."""

    __tablename__ = "kyc_submissions"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), default=KYC_PENDING, index=True, nullable=False)
    details: Mapped[str] = mapped_column(Text, nullable=False)
    # Keyed hash of the identity number, so one card cannot verify two accounts.
    id_number_hash: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    id_front: Mapped[str] = mapped_column(Text, nullable=False)
    id_back: Mapped[str] = mapped_column(Text, nullable=False)
    selfie: Mapped[str] = mapped_column(Text, nullable=False)
    admin_note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship("User")
