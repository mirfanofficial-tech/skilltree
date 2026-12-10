from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel


class AffiliateOut(ORMModel):
    id: UUID
    user_id: UUID
    referral_code: str
    status: str
    created_at: datetime


class AffiliateStatsOut(BaseModel):
    total_clicks: int
    total_referrals: int
    paid_orders: int
    total_earnings: Decimal
    pending_balance: Decimal
    available_balance: Decimal
    reserved_balance: Decimal
    reversed_amount: Decimal


class ReferralOut(BaseModel):
    user_id: UUID
    full_name: str
    email: str
    joined_at: datetime
    order_count: int
    total_amount: Decimal


class CommissionOut(ORMModel):
    id: UUID
    order_id: UUID | None = None
    product_order_id: UUID | None = None
    amount: Decimal
    paid_amount: Decimal
    rate_snapshot: Decimal
    status: str
    approve_after: datetime
    created_at: datetime


class PayoutCreateIn(BaseModel):
    amount: Decimal = Field(gt=0)
    method: str = Field(min_length=2, max_length=60)
    account_details: dict[str, Any]


class PayoutOut(ORMModel):
    id: UUID
    amount: Decimal
    method: str
    status: str
    admin_note: str | None
    processed_at: datetime | None
    created_at: datetime
    account_details: dict[str, Any] | None = None
