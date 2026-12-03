from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel

from app.schemas.auth import UserOut
from app.schemas.common import ORMModel
from app.schemas.orders import OrderOut, PaymentOut


class AdminOrderOut(OrderOut):
    user_email: str
    package_name: str
    payments: list[PaymentOut]


class AdminAffiliateOut(ORMModel):
    id: UUID
    user_id: UUID
    user_name: str
    user_email: str
    referral_code: str
    status: str
    created_at: datetime
    total_earnings: Decimal
    available_balance: Decimal


class SettingOut(ORMModel):
    key: str
    value: Any


class SettingUpdateIn(BaseModel):
    value: Any = None


class ReportOut(BaseModel):
    revenue: Decimal
    paid_orders: int
    total_orders: int
    refunded_orders: int
    top_packages: list[dict[str, Any]]
    top_affiliates: list[dict[str, Any]]


class AuditLogOut(ORMModel):
    id: UUID
    admin_id: UUID
    admin_email: str
    action: str
    entity: str
    entity_id: str | None
    details: dict[str, Any]
    created_at: datetime


class AdminUserOut(UserOut):
    pass
