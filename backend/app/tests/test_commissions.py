from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select

from app.models.commission import Commission, CommissionStatus
from app.models.enrollment import Enrollment
from app.models.order import Order, OrderStatus
from app.models.user import UserRole
from app.services import commission_service, order_service
from app.tests.conftest import (
    auth_headers,
    create_active_affiliate,
    create_course,
    create_package,
    create_user,
    past_time,
)


async def pending_order(db, user, package, affiliate=None) -> Order:
    order = Order(
        user_id=user.id,
        package_id=package.id,
        amount=package.price,
        currency=package.currency,
        status=OrderStatus.PENDING,
        affiliate_id=affiliate.id if affiliate else None,
        commission_rate_snapshot=package.commission_rate,
    )
    db.add(order)
    await db.flush()
    return order


def test_calculate_commission_uses_decimal_and_half_up() -> None:
    assert commission_service.calculate_commission(Decimal("100.05"), Decimal("15.00")) == Decimal("15.01")
    assert commission_service.calculate_commission(Decimal("0.01"), Decimal("0.49")) == Decimal("0.00")
    assert commission_service.calculate_commission(Decimal("250.00"), Decimal("20.00")) == Decimal("50.00")


async def test_commission_uses_order_snapshot_not_current_package_rate(db_session) -> None:
    affiliate_user = await create_user(db_session, "snapshot-affiliate@example.com")
    affiliate = await create_active_affiliate(db_session, affiliate_user, "SNAP20")
    buyer = await create_user(db_session, "snapshot-buyer@example.com")
    course = await create_course(db_session, "snapshot-course")
    package = await create_package(
        db_session, [course], slug="snapshot-bundle", price=Decimal("100.00"), commission_rate=Decimal("20.00")
    )

    order = await pending_order(db_session, buyer, package, affiliate)
    await order_service.fulfill_paid_order(db_session, order.id)

    package.commission_rate = Decimal("30.00")
    await db_session.commit()

    commission = await db_session.scalar(select(Commission).where(Commission.order_id == order.id))
    assert commission is not None
    assert commission.rate_snapshot == Decimal("20.00")
    assert commission.amount == Decimal("20.00")
    assert commission.status == CommissionStatus.PENDING
    now = datetime.now(UTC)
    if commission.approve_after.tzinfo is None:
        now = now.replace(tzinfo=None)
    assert commission.approve_after > now


async def test_approval_job_only_approves_due_commissions(db_session) -> None:
    affiliate_user = await create_user(db_session, "job-affiliate@example.com")
    affiliate = await create_active_affiliate(db_session, affiliate_user, "JOB20")
    buyer = await create_user(db_session, "job-buyer@example.com")
    course = await create_course(db_session, "job-course")
    package = await create_package(db_session, [course], slug="job-bundle")

    due_order = await pending_order(db_session, buyer, package, affiliate)
    due_commission = await commission_service.create_for_order(
        db_session, await order_service.fulfill_paid_order(db_session, due_order.id)
    )
    future_order = await pending_order(db_session, buyer, package, affiliate)
    future_commission = await commission_service.create_for_order(
        db_session, await order_service.fulfill_paid_order(db_session, future_order.id)
    )
    assert due_commission is not None and future_commission is not None

    due_commission.approve_after = past_time(1)
    future_commission.approve_after = datetime.now(UTC) + timedelta(days=1)
    await db_session.commit()

    approved = await commission_service.approve_due(db_session)
    await db_session.commit()
    assert approved == 1

    await db_session.refresh(due_commission)
    await db_session.refresh(future_commission)
    assert due_commission.status == CommissionStatus.APPROVED
    assert future_commission.status == CommissionStatus.PENDING


async def test_refund_reverses_commission_and_deactivates_enrollments(client, db_session) -> None:
    admin = await create_user(db_session, "refund-admin@example.com", UserRole.ADMIN)
    affiliate_user = await create_user(db_session, "refund-affiliate@example.com")
    affiliate = await create_active_affiliate(db_session, affiliate_user, "REFUND20")
    buyer = await create_user(db_session, "refund-buyer@example.com")
    course = await create_course(db_session, "refund-course")
    package = await create_package(db_session, [course], slug="refund-bundle")

    order = await pending_order(db_session, buyer, package, affiliate)
    await order_service.fulfill_paid_order(db_session, order.id)

    response = await client.post(
        f"/api/v1/admin/orders/{order.id}/refund", headers=auth_headers(admin)
    )
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "refunded"

    await db_session.refresh(order)
    commission = await db_session.scalar(select(Commission).where(Commission.order_id == order.id))
    enrollment = await db_session.scalar(select(Enrollment).where(Enrollment.order_id == order.id))
    assert order.status == OrderStatus.REFUNDED
    assert order.refunded_at is not None
    assert commission is not None and commission.status == CommissionStatus.REVERSED
    assert enrollment is not None and enrollment.is_active is False

    audit = await client.get(
        "/api/v1/admin/audit-logs?action=refund&entity=order", headers=auth_headers(admin)
    )
    assert audit.status_code == 200, audit.text
    assert audit.json()["pagination"]["total"] == 1


async def test_order_without_affiliate_creates_no_commission(db_session) -> None:
    buyer = await create_user(db_session, "no-aff-buyer@example.com")
    course = await create_course(db_session, "no-aff-course")
    package = await create_package(db_session, [course], slug="no-aff-bundle")

    order = await pending_order(db_session, buyer, package)
    await order_service.fulfill_paid_order(db_session, order.id)

    commission_count = await db_session.scalar(
        select(func.count(Commission.id)).where(Commission.order_id == order.id)
    )
    enrollment_count = await db_session.scalar(
        select(func.count(Enrollment.id)).where(Enrollment.order_id == order.id)
    )
    assert commission_count == 0
    assert enrollment_count == 1

    order_id: UUID = order.id
    assert order_id is not None
