from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.email import email_service
from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.core.payments import MANUAL_PAYMENT_METHODS
from app.models.affiliate import Affiliate, AffiliateStatus
from app.models.order import Order, OrderStatus
from app.models.package import Package
from app.models.payment import Payment, PaymentStatus
from app.models.user import User
from app.schemas.orders import OrderCreateIn, WebhookIn
from app.services import commission_service, discount_service, enrollment_service, rank_service


def _now() -> datetime:
    return datetime.now(UTC)


async def _locked_order(db: AsyncSession, order_id: UUID) -> Order:
    stmt = select(Order).where(Order.id == order_id)
    bind = db.bind
    if bind is not None and bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    order = await db.scalar(stmt)
    if order is None:
        raise NotFoundError("Order not found.")
    return order


async def resolve_affiliate(db: AsyncSession, ref_code: str | None, buyer_id: UUID) -> Affiliate | None:
    if not ref_code:
        return None
    affiliate = await db.scalar(
        select(Affiliate)
        .join(User, User.id == Affiliate.user_id)
        .where(
            Affiliate.referral_code == ref_code.strip().upper(),
            Affiliate.status == AffiliateStatus.ACTIVE,
            User.is_active.is_(True),
        )
    )
    if affiliate is None:
        raise ValidationError("Invalid or inactive referral code.", details={"ref_code": "invalid"})
    # Rule 2: no self-referral commission.
    if affiliate.user_id == buyer_id:
        return None
    return affiliate


async def registered_referrer(db: AsyncSession, user: User) -> Affiliate | None:
    if user.referred_by_affiliate_id is None:
        return None
    affiliate = await db.scalar(
        select(Affiliate)
        .join(User, User.id == Affiliate.user_id)
        .where(
            Affiliate.id == user.referred_by_affiliate_id,
            Affiliate.status == AffiliateStatus.ACTIVE,
            User.is_active.is_(True),
        )
    )
    # No self-referral commission.
    return None if affiliate is None or affiliate.user_id == user.id else affiliate


async def create_order(db: AsyncSession, user: User, data: OrderCreateIn) -> Order:
    package = await db.scalar(select(Package).where(Package.id == data.package_id))
    if package is None or not package.is_active:
        raise NotFoundError("Package is not available.")

    # Whoever referred this person at sign-up keeps the credit, whatever link they buy from.
    affiliate = await registered_referrer(db, user) or await resolve_affiliate(db, data.ref_code, user.id)
    discount = Decimal("0.00")
    code_row = None
    if data.discount_code and data.discount_code.strip():
        code_row = await discount_service.find_usable(db, data.discount_code, package, lock=True)
        discount = discount_service.discount_for(code_row, package.price)
        code_row.used_count += 1
    order = Order(
        user_id=user.id,
        package_id=package.id,
        amount=package.price - discount,
        discount_code=code_row.code if code_row else None,
        discount_amount=discount,
        currency=package.currency,
        status=OrderStatus.PENDING,
        affiliate_id=affiliate.id if affiliate else None,
        commission_rate_snapshot=package.commission_rate,
    )
    db.add(order)
    await db.commit()
    await db.refresh(order)
    return order


async def fulfill_paid_order(
    db: AsyncSession,
    order_id: UUID,
    *,
    gateway_ref: str | None = None,
    method: str = "gateway",
    amount: Decimal | None = None,
) -> Order:
    """Idempotently mark an order paid, grant access and create one commission."""
    order = await _locked_order(db, order_id)
    if order.status == OrderStatus.REFUNDED:
        raise ConflictError("Refunded orders cannot be paid.")
    if order.status == OrderStatus.PAID:
        return order

    payment: Payment | None = None
    if gateway_ref:
        payment = await db.scalar(select(Payment).where(Payment.gateway_ref == gateway_ref))
        if payment is not None and payment.order_id != order.id:
            raise ConflictError("Gateway reference belongs to another order.")

    if payment is None and gateway_ref is None:
        payment = await db.scalar(
            select(Payment)
            .where(
                Payment.order_id == order.id,
                Payment.method == method,
                Payment.status == PaymentStatus.PENDING,
            )
            .order_by(Payment.created_at.desc())
        )
    if payment is None:
        payment = Payment(
            order_id=order.id,
            method=method,
            gateway_ref=gateway_ref,
            amount=amount or order.amount,
            status=PaymentStatus.PAID,
        )
        db.add(payment)
    else:
        payment.status = PaymentStatus.PAID
        payment.amount = amount or payment.amount
        if gateway_ref and not payment.gateway_ref:
            payment.gateway_ref = gateway_ref

    paid_at = _now()
    order.status = OrderStatus.PAID
    order.paid_at = paid_at

    await enrollment_service.grant_enrollments(db, order)
    await commission_service.create_for_order(db, order)
    if order.affiliate_id is not None:
        await rank_service.recalculate_for_affiliate(db, order.affiliate_id)

    buyer = await db.get(User, order.user_id)
    if buyer is None:
        raise NotFoundError("Buyer not found.")
    buyer_email = buyer.email
    await db.commit()
    await db.refresh(order)
    await email_service.send_receipt(buyer_email, str(order.id), f"{order.amount} {order.currency}")
    return order


async def mark_payment_failed(db: AsyncSession, order_id: UUID, gateway_ref: str) -> Order:
    order = await _locked_order(db, order_id)
    payment = await db.scalar(select(Payment).where(Payment.gateway_ref == gateway_ref))
    if payment is None:
        payment = Payment(
            order_id=order.id,
            method="gateway",
            gateway_ref=gateway_ref,
            amount=order.amount,
            status=PaymentStatus.FAILED,
        )
        db.add(payment)
    else:
        payment.status = PaymentStatus.FAILED
    if order.status == OrderStatus.PENDING:
        order.status = OrderStatus.FAILED
    await db.commit()
    await db.refresh(order)
    return order


async def process_webhook(db: AsyncSession, data: WebhookIn) -> Order:
    status = data.status.strip().lower()
    succeeded = status in {"succeeded", "success", "paid", "completed"}
    if not succeeded:
        return await mark_payment_failed(db, data.order_id, data.gateway_ref)

    order = await _locked_order(db, data.order_id)
    if data.amount is not None and Decimal(str(data.amount)) != order.amount:
        raise ValidationError("Webhook amount does not match the order amount.")
    return await fulfill_paid_order(
        db,
        data.order_id,
        gateway_ref=data.gateway_ref,
        method="gateway",
        amount=data.amount or order.amount,
    )


async def approve_manual_payment(db: AsyncSession, order_id: UUID) -> Order:
    """Approve the latest pending manual payment (bank account, JazzCash or EasyPaisa).

    The payment method is taken from the pending Payment row rather than a caller
    argument so the same endpoint works for every manual method.
    """
    payment = await db.scalar(
        select(Payment)
        .where(Payment.order_id == order_id, Payment.status == PaymentStatus.PENDING)
        .order_by(Payment.created_at.desc())
    )
    if payment is None:
        raise ConflictError("No pending payment was found for this order.")
    if payment.method not in MANUAL_PAYMENT_METHODS:
        raise ConflictError("This payment method does not require manual approval.")
    return await fulfill_paid_order(db, order_id, method=payment.method)


async def approve_bank_transfer(db: AsyncSession, order_id: UUID) -> Order:
    """Backwards-compatible alias retained for existing callers and tests."""
    return await approve_manual_payment(db, order_id)


async def refund_order(db: AsyncSession, order_id: UUID) -> Order:
    order = await _locked_order(db, order_id)
    if order.status != OrderStatus.PAID:
        raise ConflictError("Only paid orders can be refunded.")

    order.status = OrderStatus.REFUNDED
    order.refunded_at = _now()
    await enrollment_service.revoke_enrollments(db, order)
    await commission_service.reverse_for_order(db, order.id)
    if order.affiliate_id is not None:
        await rank_service.recalculate_for_affiliate(db, order.affiliate_id)
    await db.commit()
    await db.refresh(order)
    return order
