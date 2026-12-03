import json
from datetime import UTC
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.encryption import decrypt, encrypt
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.models.affiliate import Affiliate, AffiliateStatus
from app.models.commission import Commission, CommissionStatus
from app.models.kyc import KYC_APPROVED, KycSubmission
from app.models.payout import PayoutRequest, PayoutStatus
from app.services import setting_service

RESERVED_STATUSES = (PayoutStatus.REQUESTED, PayoutStatus.APPROVED, PayoutStatus.PAID)


def _dec(value: Any) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.01"))


async def balances(db: AsyncSession, affiliate_id) -> dict[str, Decimal]:
    earned = _dec(
        await db.scalar(
            select(func.coalesce(func.sum(Commission.amount), 0)).where(
                Commission.affiliate_id == affiliate_id,
                Commission.status.in_([CommissionStatus.APPROVED, CommissionStatus.PAID]),
            )
        )
    )
    pending = _dec(
        await db.scalar(
            select(func.coalesce(func.sum(Commission.amount), 0)).where(
                Commission.affiliate_id == affiliate_id,
                Commission.status == CommissionStatus.PENDING,
            )
        )
    )
    reserved = _dec(
        await db.scalar(
            select(func.coalesce(func.sum(PayoutRequest.amount), 0)).where(
                PayoutRequest.affiliate_id == affiliate_id,
                PayoutRequest.status.in_(RESERVED_STATUSES),
            )
        )
    )
    reversed_amount = _dec(
        await db.scalar(
            select(func.coalesce(func.sum(Commission.amount), 0)).where(
                Commission.affiliate_id == affiliate_id,
                Commission.status == CommissionStatus.REVERSED,
            )
        )
    )
    return {
        "total_earnings": earned,
        "pending_balance": pending,
        "reserved_balance": reserved,
        "available_balance": earned - reserved,
        "reversed_amount": reversed_amount,
    }


async def require_kyc(db: AsyncSession, affiliate_id) -> None:
    """Money only leaves for members whose identity has been verified."""
    verified = await db.scalar(
        select(KycSubmission.id)
        .join(Affiliate, Affiliate.user_id == KycSubmission.user_id)
        .where(Affiliate.id == affiliate_id, KycSubmission.status == KYC_APPROVED)
    )
    if verified is None:
        raise ForbiddenError("KYC approval is required before a withdrawal.", code="kyc_required")


def account_details(payout: PayoutRequest) -> dict[str, Any]:
    try:
        return json.loads(decrypt(payout.account_details))
    except Exception:
        return {}


async def request_payout(db: AsyncSession, affiliate: Affiliate, amount: Decimal, method: str, details: dict[str, Any]) -> PayoutRequest:
    if affiliate.status != AffiliateStatus.ACTIVE:
        raise ForbiddenError("Only active affiliates can request payouts.")
    await require_kyc(db, affiliate.id)

    value = _dec(amount)
    minimum = await setting_service.get_decimal(db, "min_payout", settings.min_payout_decimal)
    if value < minimum:
        raise ValidationError(f"Minimum payout is {minimum}.")
    current = await balances(db, affiliate.id)
    if value > current["available_balance"]:
        raise ValidationError(
            f"Amount exceeds available balance of {current['available_balance']}.",
            details={"available_balance": str(current["available_balance"])},
        )

    payout = PayoutRequest(
        affiliate_id=affiliate.id,
        amount=value,
        method=method.strip(),
        account_details=encrypt(json.dumps(details)),
        status=PayoutStatus.REQUESTED,
    )
    db.add(payout)
    await db.commit()
    await db.refresh(payout)
    return payout


async def get_payout(db: AsyncSession, payout_id) -> PayoutRequest:
    payout = await db.get(PayoutRequest, payout_id)
    if payout is None:
        raise NotFoundError("Payout request not found.")
    return payout


async def update_status(
    db: AsyncSession,
    payout_id,
    target: PayoutStatus,
    *,
    admin_note: str | None = None,
) -> PayoutRequest:
    payout = await get_payout(db, payout_id)
    if target == PayoutStatus.APPROVED and payout.status != PayoutStatus.REQUESTED:
        raise ConflictError("Only requested payouts can be approved.")
    if target == PayoutStatus.REJECTED and payout.status not in (
        PayoutStatus.REQUESTED,
        PayoutStatus.APPROVED,
    ):
        raise ConflictError("This payout can no longer be rejected.")
    if target == PayoutStatus.PAID and payout.status != PayoutStatus.APPROVED:
        raise ConflictError("Only approved payouts can be marked paid.")

    if target in (PayoutStatus.APPROVED, PayoutStatus.PAID):
        await require_kyc(db, payout.affiliate_id)

    payout.status = target
    payout.admin_note = admin_note
    from datetime import datetime

    payout.processed_at = datetime.now(UTC)

    if target == PayoutStatus.PAID:
        await _mark_commissions_paid(db, payout.affiliate_id, payout.amount)

    await db.commit()
    await db.refresh(payout)
    return payout


async def _mark_commissions_paid(db: AsyncSession, affiliate_id, amount: Decimal) -> None:
    remaining = _dec(amount)
    rows = (
        await db.scalars(
            select(Commission)
            .where(
                Commission.affiliate_id == affiliate_id,
                Commission.status == CommissionStatus.APPROVED,
            )
            .order_by(Commission.created_at.asc())
        )
    ).all()
    for commission in rows:
        if remaining <= 0:
            break
        outstanding = _dec(commission.amount) - _dec(commission.paid_amount)
        if outstanding <= 0:
            continue
        allocated = min(outstanding, remaining)
        commission.paid_amount = _dec(commission.paid_amount) + allocated
        remaining = _dec(remaining - allocated)
        if commission.paid_amount >= commission.amount:
            commission.status = CommissionStatus.PAID
    await db.flush()
