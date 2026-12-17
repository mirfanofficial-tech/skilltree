"""Shop reports for the admin: sales, returns, best sellers and commission still owed.

Served under ``/compat`` with the camelCase shapes the React app expects.
"""

from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.api.v1.compat import frontend_settings
from app.db.session import get_db
from app.models.affiliate import Affiliate
from app.models.commission import Commission, CommissionStatus
from app.models.product_order import ProductOrder, ProductOrderItem
from app.models.user import User
from app.services.rank_service import COUNTED_PRODUCT_STATUSES

router = APIRouter(prefix="/compat", tags=["frontend-compat"])


def _group() -> dict[str, Any]:
    return {"orders": 0, "units": 0, "sales": Decimal("0"), "commission": Decimal("0"), "shipped": 0, "returned": 0}


def _add(
    group: dict[str, Any], order: ProductOrder, commission: Commission | None, line: ProductOrderItem | None = None
) -> None:
    """Count an order, or only one product line of it."""
    group["orders"] += 1
    # A sale is money kept: confirmed and not later cancelled or returned.
    if order.status in COUNTED_PRODUCT_STATUSES:
        group["units"] += line.quantity if line else order.quantity
        group["sales"] += line.unit_price * line.quantity if line else order.goods_total
    if commission and commission.status != CommissionStatus.REVERSED:
        group["commission"] += line.commission_amount if line else commission.amount
    if order.shipped_at:
        group["shipped"] += 1
    if order.status == "returned":
        group["returned"] += 1


def _out(group: dict[str, Any]) -> dict[str, Any]:
    return {
        **group,
        "sales": float(group["sales"]),
        "commission": float(group["commission"]),
        # Of the parcels that left, how many came back.
        "returnRate": round(group["returned"] / group["shipped"] * 100, 1) if group["shipped"] else 0,
    }


@router.get("/admin/shop-reports")
async def shop_reports(
    days: int = Query(0, ge=0, le=3650),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    people = {
        affiliate_id: {"id": str(affiliate_id), "name": name, "code": code}
        for affiliate_id, name, code in (
            await db.execute(
                select(Affiliate.id, User.full_name, Affiliate.referral_code).join(User, User.id == Affiliate.user_id)
            )
        ).all()
    }

    query = select(ProductOrder, Commission).outerjoin(Commission, Commission.product_order_id == ProductOrder.id)
    if days:
        query = query.where(ProductOrder.created_at >= datetime.now(UTC) - timedelta(days=days))

    total = _group()
    delivery = Decimal("0")
    statuses: dict[str, int] = {}
    products: dict[Any, dict[str, Any]] = {}
    sellers: dict[Any, dict[str, Any]] = {}
    for order, commission in (await db.execute(query.order_by(ProductOrder.created_at))).all():
        _add(total, order, commission)
        statuses[order.status] = statuses.get(order.status, 0) + 1
        if order.status in COUNTED_PRODUCT_STATUSES:
            delivery += order.delivery_fee
        for line in order.items:
            # A deleted product keeps its own line under the name it was sold as.
            key = line.product_id or line.product_name
            product = products.setdefault(key, {**_group(), "id": str(key)})
            product["name"] = line.product_name
            _add(product, order, commission, line)
        if order.affiliate_id in people:
            seller = sellers.setdefault(order.affiliate_id, {**_group(), **people[order.affiliate_id]})
            _add(seller, order, commission)

    # What is owed is a balance as of now, whatever period is on screen.
    owed: dict[Any, dict[str, Any]] = {}
    for commission in await db.scalars(
        select(Commission).where(
            Commission.product_order_id.is_not(None),
            Commission.status.in_((CommissionStatus.PENDING, CommissionStatus.APPROVED)),
        )
    ):
        row = owed.setdefault(
            commission.affiliate_id,
            {**people[commission.affiliate_id], "pending": Decimal("0"), "approved": Decimal("0")},
        )
        if commission.status == CommissionStatus.PENDING:
            row["pending"] += commission.amount
        else:
            row["approved"] += commission.amount - commission.paid_amount

    def best(groups: dict[Any, dict[str, Any]]) -> list[dict[str, Any]]:
        return [_out(item) for item in sorted(groups.values(), key=lambda item: (-item["sales"], -item["orders"]))]

    return {
        "currency": (await frontend_settings(db))["currency"],
        "summary": {**_out(total), "delivery": float(delivery), "statuses": statuses},
        "products": best(products),
        "affiliates": best(sellers),
        "owed": [
            {**row, "pending": float(row["pending"]), "approved": float(row["approved"])}
            for row in sorted(owed.values(), key=lambda row: -(row["approved"] + row["pending"]))
            if row["pending"] or row["approved"]
        ],
    }
