"""The affiliate's side of the shop: what they can sell, their clicks, sales and earnings.

Served under ``/compat`` with the camelCase shapes the React app expects.
"""

from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_affiliate
from app.api.v1.compat_products import _public
from app.db.session import get_db
from app.models.affiliate import Affiliate
from app.models.commission import Commission, CommissionStatus
from app.models.product import Product
from app.models.product_order import ProductOrder
from app.models.referral_click import ReferralClick
from app.services import commission_service
from app.services.rank_service import COUNTED_PRODUCT_STATUSES

router = APIRouter(prefix="/compat", tags=["frontend-compat"])


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def _sale(order: ProductOrder, commission: Commission | None) -> dict[str, Any]:
    """One referred order. Of the customer, only the name and city are shared."""
    if commission:
        state = commission.status.value
        amount = commission.amount
    else:
        # Nothing is owed until the payment is confirmed.
        waiting = order.status in ("pending", "unpaid")
        state = "waiting" if waiting else "none"
        amount = order.commission_amount if waiting else Decimal("0")
    return {
        "id": str(order.id),
        "number": order.number,
        "status": order.status,
        "reason": order.status_note,
        "productName": order.product_name,
        "quantity": order.quantity,
        "items": [{"name": line.product_name, "quantity": line.quantity} for line in order.items],
        "amount": float(order.goods_total),
        "currency": order.currency,
        "customerName": order.customer_name,
        "city": order.city,
        "commission": float(amount),
        "commissionStatus": state,
        # Known only once the parcel is delivered.
        "approvesAfter": _iso(commission.approve_after) if commission and order.status == "delivered" else None,
        "createdAt": _iso(order.created_at),
        "confirmedAt": _iso(order.confirmed_at),
        "shippedAt": _iso(order.shipped_at),
        "deliveredAt": _iso(order.delivered_at),
        "closedAt": _iso(order.closed_at),
    }


@router.get("/affiliate/shop")
async def affiliate_shop(
    request: Request,
    days: int = Query(0, ge=0, le=3650),
    affiliate: Affiliate = Depends(require_affiliate),
    db: AsyncSession = Depends(get_db),
):
    since = datetime.now(UTC) - timedelta(days=days) if days else None

    order_query = (
        select(ProductOrder, Commission)
        .outerjoin(Commission, Commission.product_order_id == ProductOrder.id)
        .where(ProductOrder.affiliate_id == affiliate.id)
        .order_by(ProductOrder.created_at.desc())
    )
    click_query = (
        select(ReferralClick.product_id, func.count(ReferralClick.id))
        .where(ReferralClick.affiliate_id == affiliate.id)
        .group_by(ReferralClick.product_id)
    )
    if since:
        order_query = order_query.where(ProductOrder.created_at >= since)
        click_query = click_query.where(ReferralClick.created_at >= since)
    rows = (await db.execute(order_query)).all()
    clicks = dict((await db.execute(click_query)).all())

    earnings = {"pending": Decimal("0"), "approved": Decimal("0"), "paid": Decimal("0"), "reversed": Decimal("0")}
    stats: dict[Any, dict[str, Any]] = {}
    for order, commission in rows:
        counted = order.status in COUNTED_PRODUCT_STATUSES
        live = commission is not None and commission.status != CommissionStatus.REVERSED
        for line in order.items:
            item = stats.setdefault(line.product_id, {"orders": 0, "units": 0, "earned": Decimal("0")})
            item["orders"] += 1
            if counted:
                item["units"] += line.quantity
            if live:
                item["earned"] += line.commission_amount
        if commission is None:
            continue
        if commission.status == CommissionStatus.APPROVED:
            earnings["approved"] += commission.amount - commission.paid_amount
            earnings["paid"] += commission.paid_amount
        else:
            earnings[commission.status.value] += commission.amount

    products = []
    query = select(Product).where(Product.is_active.is_(True)).order_by(Product.created_at.desc())
    for product in (await db.scalars(query)).all():
        mine = stats.get(product.id, {"orders": 0, "units": 0, "earned": Decimal("0")})
        products.append(
            {
                **_public(request, product),
                "commissionPerUnit": float(commission_service.product_commission(product, 1)),
                "commissionLabel": f"{float(product.commission_value):g}% of the price"
                if product.commission_type == "percent"
                else "Fixed amount",
                "clicks": clicks.get(product.id, 0),
                "orders": mine["orders"],
                "units": mine["units"],
                "earned": float(mine["earned"]),
            }
        )

    # Every referral link counts: a customer who came through any of them is credited.
    total_clicks = sum(clicks.values())
    return {
        "code": affiliate.referral_code,
        "summary": {
            "clicks": total_clicks,
            "orders": len(rows),
            "conversionRate": round(len(rows) / total_clicks * 100, 2) if total_clicks else 0,
            **{key: float(value) for key, value in earnings.items()},
        },
        "products": products,
        "sales": [_sale(order, commission) for order, commission in rows[:500]],
    }
