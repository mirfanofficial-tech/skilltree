from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.payments import DEFAULT_PAYMENT_METHODS
from app.models.setting import Setting

DEFAULTS: dict[str, Any] = {
    "default_commission_rate": float(settings.DEFAULT_COMMISSION_RATE),
    "refund_days": settings.REFUND_DAYS,
    "min_payout": float(settings.MIN_PAYOUT),
    # One delivery charge per shop order, whatever it contains.
    "shop_delivery_fee": 0,
    # Online payment only appears once the server has its Safepay keys, whatever this says.
    "enabled_payment_methods": ["gateway", *DEFAULT_PAYMENT_METHODS],
}


async def get(db: AsyncSession, key: str, default: Any = None) -> Any:
    row = await db.scalar(select(Setting).where(Setting.key == key))
    return row.value if row is not None else (DEFAULTS.get(key) if default is None else default)


async def get_decimal(db: AsyncSession, key: str, default: Decimal) -> Decimal:
    value = await get(db, key, str(default))
    try:
        return Decimal(str(value)).quantize(Decimal("0.01"))
    except Exception:
        return default


async def get_int(db: AsyncSession, key: str, default: int) -> int:
    value = await get(db, key, default)
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


async def get_all(db: AsyncSession) -> dict[str, Any]:
    rows = (await db.scalars(select(Setting))).all()
    merged = dict(DEFAULTS)
    for row in rows:
        merged[row.key] = row.value
    return merged


async def set_value(db: AsyncSession, key: str, value: Any) -> Setting:
    row = await db.scalar(select(Setting).where(Setting.key == key))
    if row is None:
        row = Setting(key=key, value=value)
        db.add(row)
    else:
        row.value = value
    await db.flush()
    return row
