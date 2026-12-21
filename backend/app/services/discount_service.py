"""Checking and applying discount codes on package orders."""

from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ValidationError
from app.models.discount import DiscountCode
from app.models.package import Package

CENTS = Decimal("0.01")


def normalise_code(code: str | None) -> str:
    return (code or "").strip().upper()


def discount_for(row: DiscountCode, price: Decimal) -> Decimal:
    """The amount a code takes off a price, never more than the price itself."""
    if row.kind == "percent":
        amount = (price * row.value / Decimal("100")).quantize(CENTS, rounding=ROUND_HALF_UP)
    else:
        amount = row.value.quantize(CENTS)
    return min(amount, price)


async def find_usable(db: AsyncSession, code: str, package: Package, *, lock: bool = False) -> DiscountCode:
    """The code, if it can be used on this package right now; otherwise a clear message."""
    query = select(DiscountCode).where(DiscountCode.code == normalise_code(code))
    if lock:
        query = query.with_for_update()
    row = await db.scalar(query)
    if row is None or not row.is_active:
        raise ValidationError("That discount code is not valid.")
    if row.expires_at is not None:
        expires = row.expires_at if row.expires_at.tzinfo else row.expires_at.replace(tzinfo=UTC)
        if expires < datetime.now(UTC):
            raise ValidationError("That discount code has expired.")
    if row.max_uses is not None and row.used_count >= row.max_uses:
        raise ValidationError("That discount code has been fully used.")
    if row.package_id is not None and row.package_id != package.id:
        raise ValidationError("That discount code does not apply to this package.")
    if discount_for(row, package.price) >= package.price:
        raise ValidationError("That discount code cannot be used on this package.")
    return row
