"""Online payment with Safepay: the buyer's return and Safepay's own webhook.

Both ways end at the same place. An order is marked paid only after Safepay itself says so:
the webhook must carry a valid signature, and a buyer's return is checked by asking Safepay.

Served under ``/compat``.
"""

from decimal import Decimal
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.compat import client_ip
from app.api.v1.compat_shop_orders import settle_online_payment
from app.core.errors import ForbiddenError, NotFoundError, ValidationError
from app.core.rate_limit import rate_limiter
from app.db.session import get_db
from app.models.order import Order, OrderStatus
from app.models.payment import Payment
from app.models.product_order import ProductOrder
from app.services import order_service, safepay_service

router = APIRouter(prefix="/compat", tags=["frontend-compat"])


class ConfirmIn(BaseModel):
    kind: Literal["shop", "package"]
    ref: str


async def _package_payment(db: AsyncSession, order_id: UUID) -> tuple[Order, Payment | None]:
    order = await db.get(Order, order_id)
    if order is None:
        raise NotFoundError("Order not found.")
    payment = await db.scalar(
        select(Payment)
        .where(Payment.order_id == order.id, Payment.method == "gateway")
        .order_by(Payment.created_at.desc())
    )
    return order, payment


async def _shop_order(db: AsyncSession, number: str) -> ProductOrder:
    row = await db.scalar(
        select(ProductOrder).where(ProductOrder.number == number.upper(), ProductOrder.payment_method == "gateway")
    )
    if row is None:
        raise NotFoundError("Order not found.")
    return row


@router.post("/payments/safepay/confirm")
async def confirm_return(body: ConfirmIn, request: Request, db: AsyncSession = Depends(get_db)):
    """The buyer came back from the payment page: ask Safepay and settle the order if it was paid."""
    await rate_limiter.check(f"safepay-confirm:ip:{client_ip(request)}", 60, 600)
    if body.kind == "shop":
        row = await _shop_order(db, body.ref)
        if row.status == "unpaid" and await safepay_service.is_paid(row.payment_reference, row.total):
            row = await settle_online_payment(db, row.id)
        return {"paid": row.status not in ("unpaid", "rejected"), "kind": "shop", "ref": row.number}

    try:
        order, payment = await _package_payment(db, UUID(body.ref))
    except ValueError:
        raise NotFoundError("Order not found.") from None
    if order.status == OrderStatus.PAID:
        return {"paid": True, "kind": "package", "ref": str(order.id)}
    if payment is not None and payment.gateway_ref and await safepay_service.is_paid(payment.gateway_ref, order.amount):
        order = await order_service.fulfill_paid_order(
            db, order.id, gateway_ref=payment.gateway_ref, method="gateway", amount=order.amount
        )
    return {"paid": order.status == OrderStatus.PAID, "kind": "package", "ref": str(order.id)}


@router.post("/payments/safepay/webhook")
async def safepay_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    raw = await request.body()
    if not safepay_service.valid_signature(raw, request.headers.get("x-sfpy-signature", "")):
        raise ForbiddenError("Invalid webhook signature.")
    try:
        event: dict[str, Any] = await request.json()
    except ValueError:
        raise ValidationError("The webhook body is not JSON.") from None

    data = event.get("data") or {}
    # A failed attempt can be retried on the same payment, so only success changes anything.
    if event.get("type") != "payment.succeeded" or data.get("state") != "TRACKER_ENDED":
        return {"ok": True, "ignored": True}
    tracker = str(data.get("tracker") or "")
    sent = data.get("amount")

    def enough(amount: Decimal) -> bool:
        return not isinstance(sent, int | float) or int(sent) >= safepay_service.to_minor(amount)

    payment = await db.scalar(select(Payment).where(Payment.gateway_ref == tracker, Payment.method == "gateway"))
    if payment is not None:
        order = await db.get(Order, payment.order_id)
        if order is None or not enough(order.amount):
            raise ValidationError("The amount paid does not match the order.")
        await order_service.fulfill_paid_order(db, order.id, gateway_ref=tracker, method="gateway", amount=order.amount)
        return {"ok": True}

    row = await db.scalar(
        select(ProductOrder).where(ProductOrder.payment_reference == tracker, ProductOrder.payment_method == "gateway")
    )
    if row is not None:
        if not enough(row.total):
            raise ValidationError("The amount paid does not match the order.")
        await settle_online_payment(db, row.id)
        return {"ok": True}
    # Not one of ours; answer normally so Safepay does not keep retrying.
    return {"ok": True, "ignored": True}
