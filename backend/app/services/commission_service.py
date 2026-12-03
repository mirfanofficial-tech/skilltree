from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.commission import Commission, CommissionStatus
from app.models.order import Order, OrderStatus
from app.services import setting_service


def calculate_commission(amount: Decimal, rate_percent: Decimal) -> Decimal:
    """Rate is a percentage (e.g. 20.00 = 20%). Always Decimal, half-up to 2dp."""
    amount = Decimal(str(amount))
    rate = Decimal(str(rate_percent))
    return (amount * rate / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


async def create_for_order(db: AsyncSession, order: Order) -> Commission | None:
    if order.affiliate_id is None or order.status != OrderStatus.PAID:
        return None

    existing = await db.scalar(select(Commission).where(Commission.order_id == order.id))
    if existing is not None:
        return existing

    rate = order.commission_rate_snapshot or Decimal("0.00")
    refund_days = await setting_service.get_int(db, "refund_days", settings.REFUND_DAYS)
    paid_at = order.paid_at or datetime.now(UTC)
    commission = Commission(
        affiliate_id=order.affiliate_id,
        order_id=order.id,
        amount=calculate_commission(order.amount, rate),
        rate_snapshot=rate,
        status=CommissionStatus.PENDING,
        approve_after=paid_at + timedelta(days=refund_days),
    )
    db.add(commission)
    await db.flush()
    return commission


async def approve_due(db: AsyncSession) -> int:
    """Approve pending commissions whose refund window has elapsed."""
    now = datetime.now(UTC)
    rows = (
        await db.execute(
            select(Commission)
            .join(Order, Order.id == Commission.order_id)
            .where(
                Commission.status == CommissionStatus.PENDING,
                Commission.approve_after <= now,
                Order.status == OrderStatus.PAID,
            )
        )
    ).scalars().all()

    for commission in rows:
        commission.status = CommissionStatus.APPROVED
    await db.flush()
    return len(rows)


async def reverse_for_order(db: AsyncSession, order_id) -> int:
    rows = (
        await db.scalars(
            select(Commission).where(
                Commission.order_id == order_id,
                Commission.status != CommissionStatus.REVERSED,
            )
        )
    ).all()
    for commission in rows:
        commission.status = CommissionStatus.REVERSED
    await db.flush()
    return len(rows)
