from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.affiliate import Affiliate
from app.models.commission import Commission, CommissionStatus
from app.models.order import Order, OrderStatus
from app.models.package import Package
from app.models.product import Product
from app.models.product_order import ProductOrder
from app.services import setting_service


def calculate_commission(amount: Decimal, rate_percent: Decimal) -> Decimal:
    """Rate is a percentage (e.g. 20.00 = 20%). Always Decimal, half-up to 2dp."""
    amount = Decimal(str(amount))
    rate = Decimal(str(rate_percent))
    return (amount * rate / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def product_commission(product: Product, quantity: int) -> Decimal:
    """What a sale of this product earns an affiliate."""
    if product.commission_type == "percent":
        return calculate_commission(product.price * quantity, product.commission_value)
    return (product.commission_value * quantity).quantize(Decimal("0.01"))


async def _approval_date(db: AsyncSession, start: datetime) -> datetime:
    return start + timedelta(days=await setting_service.get_int(db, "refund_days", settings.REFUND_DAYS))


async def create_for_product_order(db: AsyncSession, order: ProductOrder) -> Commission | None:
    """Owed once the payment is confirmed; the refund window starts at delivery."""
    if order.affiliate_id is None or order.commission_amount <= 0:
        return None
    existing = await db.scalar(select(Commission).where(Commission.product_order_id == order.id))
    if existing is not None:
        return existing
    goods = order.goods_total
    commission = Commission(
        affiliate_id=order.affiliate_id,
        product_order_id=order.id,
        amount=order.commission_amount,
        rate_snapshot=min((order.commission_amount * 100 / goods).quantize(Decimal("0.01")), Decimal("100")),
        status=CommissionStatus.PENDING,
        approve_after=await _approval_date(db, order.confirmed_at or datetime.now(UTC)),
    )
    db.add(commission)
    await db.flush()
    return commission


async def product_order_delivered(db: AsyncSession, order: ProductOrder) -> None:
    commission = await db.scalar(select(Commission).where(Commission.product_order_id == order.id))
    if commission is not None:
        commission.approve_after = await _approval_date(db, order.delivered_at or datetime.now(UTC))
        await db.flush()


async def reverse_for_product_order(db: AsyncSession, product_order_id) -> None:
    commission = await db.scalar(select(Commission).where(Commission.product_order_id == product_order_id))
    if commission is not None:
        commission.status = CommissionStatus.REVERSED
        await db.flush()


async def owns_package(db: AsyncSession, user_id) -> bool:
    """Whether this person has bought a package. Only they can earn on other people's package purchases."""
    return bool(
        await db.scalar(
            select(Order.id).where(Order.user_id == user_id, Order.status == OrderStatus.PAID).limit(1)
        )
    )


async def owned_package_name(db: AsyncSession, user_id) -> str | None:
    """The name of the most valuable package this person has bought, or None if they have none."""
    return await db.scalar(
        select(Package.name)
        .join(Order, Order.package_id == Package.id)
        .where(Order.user_id == user_id, Order.status == OrderStatus.PAID)
        .order_by(Package.price.desc())
        .limit(1)
    )


async def create_for_order(db: AsyncSession, order: Order) -> Commission | None:
    if order.affiliate_id is None or order.status != OrderStatus.PAID:
        return None
    # Without a package of their own, an affiliate earns from products only.
    owner = await db.scalar(select(Affiliate.user_id).where(Affiliate.id == order.affiliate_id))
    if owner is None or not await owns_package(db, owner):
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
            .outerjoin(Order, Order.id == Commission.order_id)
            .outerjoin(ProductOrder, ProductOrder.id == Commission.product_order_id)
            .where(
                Commission.status == CommissionStatus.PENDING,
                Commission.approve_after <= now,
                or_(Order.status == OrderStatus.PAID, ProductOrder.status == "delivered"),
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
