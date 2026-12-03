import re
import secrets
from decimal import Decimal

from fastapi import APIRouter, Depends, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_affiliate
from app.core.errors import ConflictError, NotFoundError
from app.db.session import get_db
from app.models.affiliate import Affiliate, AffiliateStatus
from app.models.commission import Commission
from app.models.order import Order, OrderStatus
from app.models.payout import PayoutRequest
from app.models.referral_click import ReferralClick
from app.models.user import User
from app.schemas.affiliate import (
    AffiliateOut,
    AffiliateStatsOut,
    CommissionOut,
    PayoutCreateIn,
    PayoutOut,
    ReferralOut,
)
from app.schemas.common import PaginationParams, from_orm_with, paginate
from app.services import payout_service

router = APIRouter(prefix="/affiliate", tags=["affiliate"])


def _generate_code(full_name: str) -> str:
    base = re.sub(r"[^A-Za-z0-9]", "", full_name)[:6].upper() or "AFF"
    return f"{base}{secrets.token_hex(3).upper()}"


async def _get_affiliate_or_404(db: AsyncSession, user: User) -> Affiliate:
    affiliate = await db.scalar(select(Affiliate).where(Affiliate.user_id == user.id))
    if affiliate is None:
        raise NotFoundError("Affiliate profile not found.")
    return affiliate


@router.post("/apply", response_model=AffiliateOut, status_code=status.HTTP_201_CREATED)
async def apply(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    existing = await db.scalar(select(Affiliate).where(Affiliate.user_id == current_user.id))
    if existing is not None:
        raise ConflictError("An affiliate application already exists.")

    code = _generate_code(current_user.full_name)
    while await db.scalar(select(Affiliate.id).where(Affiliate.referral_code == code)):
        code = _generate_code(current_user.full_name)

    affiliate = Affiliate(
        user_id=current_user.id,
        referral_code=code,
        status=AffiliateStatus.PENDING,
    )
    db.add(affiliate)
    await db.commit()
    await db.refresh(affiliate)
    return affiliate


@router.get("/me", response_model=AffiliateOut)
async def me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await _get_affiliate_or_404(db, current_user)


@router.get("/stats", response_model=AffiliateStatsOut)
async def stats(
    affiliate: Affiliate = Depends(require_affiliate),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    balances = await payout_service.balances(db, affiliate.id)
    clicks = int(
        await db.scalar(select(func.count(ReferralClick.id)).where(ReferralClick.affiliate_id == affiliate.id))
        or 0
    )
    referrals = int(
        await db.scalar(
            select(func.count(func.distinct(Order.user_id))).where(
                Order.affiliate_id == affiliate.id, Order.status == OrderStatus.PAID
            )
        )
        or 0
    )
    paid_orders = int(
        await db.scalar(
            select(func.count(Order.id)).where(
                Order.affiliate_id == affiliate.id, Order.status == OrderStatus.PAID
            )
        )
        or 0
    )
    return AffiliateStatsOut(
        total_clicks=clicks,
        total_referrals=referrals,
        paid_orders=paid_orders,
        total_earnings=balances["total_earnings"],
        pending_balance=balances["pending_balance"],
        available_balance=balances["available_balance"],
        reserved_balance=balances["reserved_balance"],
        reversed_amount=balances["reversed_amount"],
    )


@router.get("/referrals", response_model=list[ReferralOut])
async def referrals(
    affiliate: Affiliate = Depends(require_affiliate),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(
                User.id,
                User.full_name,
                User.email,
                User.created_at,
                func.count(Order.id),
                func.coalesce(func.sum(Order.amount), Decimal("0")),
            )
            .join(Order, Order.user_id == User.id)
            .where(Order.affiliate_id == affiliate.id, Order.status == OrderStatus.PAID)
            .group_by(User.id, User.full_name, User.email, User.created_at)
            .order_by(User.created_at.desc())
        )
    ).all()
    return [
        ReferralOut(
            user_id=user_id,
            full_name=full_name,
            email=email,
            joined_at=joined_at,
            order_count=int(count),
            total_amount=Decimal(str(total)),
        )
        for user_id, full_name, email, joined_at, count, total in rows
    ]


@router.get("/commissions", response_model=dict)
async def commissions(
    params: PaginationParams = Depends(),
    affiliate: Affiliate = Depends(require_affiliate),
    db: AsyncSession = Depends(get_db),
):
    total = int(
        await db.scalar(select(func.count(Commission.id)).where(Commission.affiliate_id == affiliate.id)) or 0
    )
    rows = (
        await db.scalars(
            select(Commission)
            .where(Commission.affiliate_id == affiliate.id)
            .order_by(Commission.created_at.desc())
            .limit(params.page_size)
            .offset(params.offset)
        )
    ).all()
    return paginate([CommissionOut.model_validate(row) for row in rows], total, params)


@router.post("/payouts", response_model=PayoutOut, status_code=status.HTTP_201_CREATED)
async def request_payout(
    data: PayoutCreateIn,
    affiliate: Affiliate = Depends(require_affiliate),
    db: AsyncSession = Depends(get_db),
):
    payout = await payout_service.request_payout(
        db, affiliate, data.amount, data.method, data.account_details
    )
    return from_orm_with(
        PayoutOut,
        payout,
        account_details=payout_service.account_details(payout),
    )


@router.get("/payouts", response_model=list[PayoutOut])
async def my_payouts(
    affiliate: Affiliate = Depends(require_affiliate),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.scalars(
            select(PayoutRequest)
            .where(PayoutRequest.affiliate_id == affiliate.id)
            .order_by(PayoutRequest.created_at.desc())
        )
    ).all()
    return [
        from_orm_with(PayoutOut, row, account_details=payout_service.account_details(row))
        for row in rows
    ]
