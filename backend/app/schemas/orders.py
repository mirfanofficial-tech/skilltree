from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel


class OrderCreateIn(BaseModel):
    package_id: UUID
    ref_code: str | None = Field(default=None, max_length=40)
    discount_code: str | None = Field(default=None, max_length=40)


class OrderOut(ORMModel):
    id: UUID
    package_id: UUID
    amount: Decimal
    currency: str
    status: str
    affiliate_id: UUID | None
    commission_rate_snapshot: Decimal | None
    paid_at: datetime | None
    refunded_at: datetime | None
    created_at: datetime


class PaymentOut(ORMModel):
    id: UUID
    order_id: UUID
    method: str
    gateway_ref: str | None
    amount: Decimal
    status: str
    proof_url: str | None
    created_at: datetime


class WebhookIn(BaseModel):
    event: str = Field(default="payment.succeeded")
    order_id: UUID
    gateway_ref: str
    status: str
    amount: Decimal | None = None
