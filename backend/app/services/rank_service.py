"""Affiliate ranks based on personal sales volume.

A rank is the highest active tier whose ``min_sales`` is less than or equal to
the affiliate's paid-order volume. Tiers are admin-managed in ``rank_tiers``.
"""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import func, select, union_all
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.affiliate import Affiliate
from app.models.order import Order, OrderStatus
from app.models.product_order import ProductOrder
from app.models.rank import RankTier

# A product order counts as a sale from payment confirmation until it is cancelled or returned.
COUNTED_PRODUCT_STATUSES = ("confirmed", "shipped", "delivered")


def sales_rows():
    """Every referred sale, package or product: affiliate_id, amount and when it counted."""
    packages = select(
        Order.affiliate_id.label("affiliate_id"), Order.amount.label("amount"), Order.paid_at.label("at")
    ).where(Order.status == OrderStatus.PAID, Order.affiliate_id.is_not(None))
    products = select(
        ProductOrder.affiliate_id, ProductOrder.unit_price * ProductOrder.quantity, ProductOrder.confirmed_at
    ).where(ProductOrder.status.in_(COUNTED_PRODUCT_STATUSES), ProductOrder.affiliate_id.is_not(None))
    return union_all(packages, products).subquery()


DEFAULT_RANKS: list[tuple[str, str, str, int]] = [
    ("Starter", "starter", "0.00", 1),
    ("Bronze", "bronze", "10000.00", 2),
    ("Silver", "silver", "25000.00", 3),
    ("Gold", "gold", "50000.00", 4),
    ("Platinum", "platinum", "100000.00", 5),
    ("Diamond", "diamond", "200000.00", 6),
]


def _dec(value: Any) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.01"))


async def personal_sales(db: AsyncSession, affiliate_id: UUID) -> Decimal:
    """Value of the package and product sales attributed to the affiliate, without delivery."""
    sales = sales_rows()
    total = await db.scalar(
        select(func.coalesce(func.sum(sales.c.amount), 0)).where(sales.c.affiliate_id == affiliate_id)
    )
    return _dec(total)


async def active_tiers(db: AsyncSession) -> list[RankTier]:
    return list(
        (
            await db.scalars(
                select(RankTier)
                .where(RankTier.is_active.is_(True))
                .order_by(RankTier.min_sales.asc(), RankTier.sort_order.asc())
            )
        ).all()
    )


def resolve_rank(tiers: list[RankTier], total_sales: Decimal) -> RankTier | None:
    """Highest tier reached for the given volume (tiers sorted ascending)."""
    total = _dec(total_sales)
    match: RankTier | None = None
    for tier in tiers:
        if total >= _dec(tier.min_sales):
            match = tier
        else:
            break
    return match


async def recalculate_affiliate(
    db: AsyncSession,
    affiliate: Affiliate,
    *,
    total_sales: Decimal | None = None,
) -> Affiliate:
    tiers = await active_tiers(db)
    total = total_sales if total_sales is not None else await personal_sales(db, affiliate.id)
    total = _dec(total)
    rank = resolve_rank(tiers, total)
    affiliate.total_sales = total
    affiliate.rank_id = rank.id if rank is not None else None
    affiliate.rank_updated_at = datetime.now(UTC)
    await db.flush()
    return affiliate


async def recalculate_for_affiliate(db: AsyncSession, affiliate_id: UUID) -> Affiliate | None:
    affiliate = await db.get(Affiliate, affiliate_id)
    if affiliate is None:
        return None
    return await recalculate_affiliate(db, affiliate)


async def recalculate_all(db: AsyncSession) -> int:
    tiers = await active_tiers(db)
    affiliates = (await db.scalars(select(Affiliate))).all()
    now = datetime.now(UTC)
    for affiliate in affiliates:
        total = await personal_sales(db, affiliate.id)
        rank = resolve_rank(tiers, total)
        affiliate.total_sales = total
        affiliate.rank_id = rank.id if rank is not None else None
        affiliate.rank_updated_at = now
    await db.flush()
    return len(affiliates)


async def progress_for_affiliate(db: AsyncSession, affiliate: Affiliate) -> dict[str, Any]:
    """Current rank, next rank, and progress toward the next one."""
    tiers = await active_tiers(db)
    total = await personal_sales(db, affiliate.id)
    current = resolve_rank(tiers, total)
    next_tier = next((tier for tier in tiers if _dec(tier.min_sales) > total), None)

    base = _dec(current.min_sales) if current is not None else Decimal("0.00")
    if next_tier is not None:
        target = _dec(next_tier.min_sales)
        span = target - base
        progress = ((total - base) / span * Decimal("100")) if span > 0 else Decimal("100")
        progress = max(Decimal("0"), min(Decimal("100"), progress))
        amount_to_next = max(Decimal("0.00"), target - total)
    else:
        progress = Decimal("100")
        amount_to_next = Decimal("0.00")

    return {
        "totalSales": total,
        "rank": current,
        "nextRank": next_tier,
        "progress": float(progress.quantize(Decimal("0.01"))),
        "amountToNext": amount_to_next,
    }
