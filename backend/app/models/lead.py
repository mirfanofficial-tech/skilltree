"""People who left their details on the website, for the admin team to contact."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDMixin

LEAD_STATUSES = ("new", "contacted", "interested", "enrolled", "not_interested")


class Lead(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "leads"

    # "popup" is the Not sure where to start form, "contact" the contact page.
    source: Mapped[str] = mapped_column(String(20), default="popup", index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    age: Mapped[str] = mapped_column(String(10), default="", nullable=False)
    whatsapp: Mapped[str] = mapped_column(String(32), default="", nullable=False)
    email: Mapped[str] = mapped_column(String(254), default="", nullable=False)
    profession: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    subject: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    message: Mapped[str] = mapped_column(Text, default="", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="new", index=True, nullable=False)
    # What the staff member learned or agreed on the call.
    staff_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    contacted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
