import hashlib
import hmac
from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, Request, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.errors import ConflictError, ForbiddenError, ValidationError
from app.core.payments import MANUAL_PAYMENT_METHODS
from app.core.storage import storage
from app.db.session import get_db
from app.models.order import Order, OrderStatus
from app.models.payment import Payment, PaymentStatus
from app.models.user import User
from app.schemas.common import from_orm_with
from app.schemas.orders import OrderOut, PaymentOut, WebhookIn
from app.services import order_service

router = APIRouter(tags=["payments"])


@router.post("/payments/{order_id}/proof", response_model=PaymentOut, status_code=201)
async def upload_payment_proof(
    order_id: UUID,
    file: UploadFile = File(...),
    method: str = Query(default="bank_transfer"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if method not in MANUAL_PAYMENT_METHODS:
        raise ValidationError("This payment method does not support proof upload.")
    order = await db.get(Order, order_id)
    if order is None:
        from app.core.errors import NotFoundError

        raise NotFoundError("Order not found.")
    if order.user_id != current_user.id:
        raise ForbiddenError("You cannot upload proof for this order.")
    if order.status != OrderStatus.PENDING:
        raise ConflictError("Payment proof can only be uploaded for pending orders.")

    key = await storage.save(file, f"proofs/{order.id}")
    payment = Payment(
        order_id=order.id,
        method=method,
        amount=order.amount,
        status=PaymentStatus.PENDING,
        proof_url=key,
    )
    db.add(payment)
    await db.commit()
    await db.refresh(payment)
    return from_orm_with(
        PaymentOut,
        payment,
        proof_url=storage.signed_url(payment.proof_url) if payment.proof_url else None,
    )


@router.post("/payments/webhook", response_model=OrderOut)
async def payment_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    body = await request.body()
    provided = request.headers.get("x-webhook-signature", "")
    expected = hmac.new(settings.WEBHOOK_SECRET.encode("utf-8"), body, hashlib.sha256).hexdigest()
    provided_hex = provided.removeprefix("sha256=").strip()
    if not hmac.compare_digest(expected, provided_hex):
        raise ForbiddenError("Invalid webhook signature.")

    data = WebhookIn.model_validate_json(body)
    return await order_service.process_webhook(db, data)
