"""Create (or remove) a demo affiliate with believable earnings.

Run inside the API container, reading the script from stdin:

    docker compose exec -T -e DEMO_PASSWORD='choose-a-password' api python - create < demo_affiliate.py
    docker compose exec -T api python - remove < demo_affiliate.py

Everything it adds is tagged DEMO-KASHIF (orders) or uses the demo e-mail addresses below, so
``remove`` takes out exactly those rows and nothing else. Real orders are never touched.
"""

from __future__ import annotations

import asyncio
import os
import sys
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import delete, select

from app.core.security import hash_password
from app.db.session import AsyncSessionLocal
from app.models.affiliate import Affiliate, AffiliateStatus
from app.models.commission import Commission, CommissionStatus
from app.models.order import Order, OrderStatus
from app.models.package import Package
from app.models.user import User, UserRole

TAG = "DEMO-KASHIF"
NAME = "Kashif Ali"
EMAIL = "kashi-demo@gmail.com"

def demo_password() -> str:
    """The login password comes from the environment, never from this file."""
    value = os.environ.get("DEMO_PASSWORD", "")
    if len(value) < 8:
        raise SystemExit("Set DEMO_PASSWORD (at least 8 characters) before running create.")
    return value


CODE = "KASHIF"
BUYER_EMAIL = "demo-buyer-kashif@example.com"
PACKAGE_NAME = "Ultimate Package"
RATE = Decimal("10")

# (days ago, commission amount). Today and last 7 days stay clear of any midnight edge.
# today 15,000 | last 7 days 1,00,000 | last 30 days 2,50,000 | total 5,00,000
SALES: list[tuple[float, int, CommissionStatus]] = [
    (0.01, 9_000, CommissionStatus.PENDING),
    (0.02, 6_000, CommissionStatus.PENDING),
    (1, 20_000, CommissionStatus.PAID),
    (2, 15_000, CommissionStatus.PAID),
    (3, 25_000, CommissionStatus.PAID),
    (4, 10_000, CommissionStatus.PAID),
    (5, 15_000, CommissionStatus.PAID),
    (9, 30_000, CommissionStatus.PAID),
    (12, 25_000, CommissionStatus.PAID),
    (16, 20_000, CommissionStatus.PAID),
    (20, 30_000, CommissionStatus.PAID),
    (24, 25_000, CommissionStatus.PAID),
    (27, 20_000, CommissionStatus.PAID),
    (35, 40_000, CommissionStatus.PAID),
    (42, 30_000, CommissionStatus.PAID),
    (50, 35_000, CommissionStatus.PAID),
    (58, 30_000, CommissionStatus.PAID),
    (66, 35_000, CommissionStatus.PAID),
    (74, 30_000, CommissionStatus.PAID),
    (82, 25_000, CommissionStatus.PAID),
    (88, 25_000, CommissionStatus.PAID),
]


async def create(db) -> dict:
    if await db.scalar(select(User).where(User.email == EMAIL)) is not None:
        raise SystemExit(f"{EMAIL} already exists. Run remove first.")
    package = await db.scalar(select(Package).where(Package.name == PACKAGE_NAME))
    if package is None:
        raise SystemExit(f"Package '{PACKAGE_NAME}' not found.")
    now = datetime.now(UTC)

    user = User(
        full_name=NAME,
        email=EMAIL,
        password_hash=hash_password(demo_password()),
        role=UserRole.AFFILIATE,
        is_active=True,
        email_verified=True,
    )
    buyer = User(
        full_name="Demo Buyer",
        email=BUYER_EMAIL,
        password_hash=hash_password("Not-A-Real-Login-0000"),
        role=UserRole.STUDENT,
        is_active=False,
        email_verified=True,
    )
    db.add_all([user, buyer])
    await db.flush()
    affiliate = Affiliate(user_id=user.id, referral_code=CODE, status=AffiliateStatus.ACTIVE)
    db.add(affiliate)
    await db.flush()
    # Their own package, so the package name shows and network pages open.
    db.add(
        Order(
            user_id=user.id,
            package_id=package.id,
            amount=Decimal("0.00"),
            currency=package.currency,
            status=OrderStatus.PAID,
            paid_at=now - timedelta(days=95),
            commission_rate_snapshot=Decimal("0.00"),
            notes=TAG,
            created_at=now - timedelta(days=95),
        )
    )
    total = Decimal("0")
    for days_ago, amount, status in SALES:
        when = now - timedelta(days=days_ago)
        value = Decimal(amount)
        order = Order(
            user_id=buyer.id,
            package_id=package.id,
            amount=(value * 100 / RATE).quantize(Decimal("0.01")),
            currency=package.currency,
            status=OrderStatus.PAID,
            affiliate_id=affiliate.id,
            commission_rate_snapshot=RATE,
            paid_at=when,
            notes=TAG,
            created_at=when,
        )
        db.add(order)
        await db.flush()
        db.add(
            Commission(
                affiliate_id=affiliate.id,
                order_id=order.id,
                amount=value,
                paid_amount=value if status == CommissionStatus.PAID else Decimal("0.00"),
                rate_snapshot=RATE,
                status=status,
                # Pending ones stay pending: nothing approves them for years.
                approve_after=now + timedelta(days=3650) if status == CommissionStatus.PENDING else when,
                created_at=when,
            )
        )
        total += value
    affiliate.total_sales = (total * 100 / RATE).quantize(Decimal("0.01"))
    await db.commit()
    return {"email": EMAIL, "code": CODE, "total": str(total)}


async def remove(db) -> dict:
    orders = (await db.scalars(select(Order.id).where(Order.notes == TAG))).all()
    emails = [EMAIL, BUYER_EMAIL]
    users = (await db.scalars(select(User.id).where(User.email.in_(emails)))).all()
    affiliates = (await db.scalars(select(Affiliate.id).where(Affiliate.user_id.in_(users)))).all()
    await db.execute(delete(Commission).where(Commission.affiliate_id.in_(affiliates)))
    await db.execute(delete(Order).where(Order.id.in_(orders)))
    await db.execute(delete(Affiliate).where(Affiliate.id.in_(affiliates)))
    await db.execute(delete(User).where(User.id.in_(users)))
    await db.commit()
    return {"orders": len(orders), "users": len(users), "affiliates": len(affiliates)}


async def main(action: str) -> None:
    async with AsyncSessionLocal() as db:
        result = await (create(db) if action == "create" else remove(db))
    print(result)


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in ("create", "remove"):
        raise SystemExit("usage: python - create|remove")
    asyncio.run(main(sys.argv[1]))
