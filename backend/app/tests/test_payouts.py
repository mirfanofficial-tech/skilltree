from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select

from app.models.affiliate import Affiliate
from app.models.commission import Commission, CommissionStatus
from app.models.enrollment import Enrollment
from app.models.order import Order, OrderStatus
from app.models.payout import PayoutRequest, PayoutStatus
from app.models.user import UserRole
from app.services import order_service, payout_service, setting_service
from app.tests.conftest import (
    auth_headers,
    create_active_affiliate,
    create_course,
    create_package,
    create_user,
)


async def approved_commissions_setup(db, number_of_orders: int = 2):
    affiliate_user = await create_user(db, "payout-affiliate@example.com", full_name="Payout Affiliate")
    affiliate = await create_active_affiliate(db, affiliate_user, "PAYOUT20")
    buyer = await create_user(db, "payout-buyer@example.com")
    course = await create_course(db, "payout-course")
    package = await create_package(
        db, [course], slug="payout-bundle", price=Decimal("100.00"), commission_rate=Decimal("20.00")
    )

    for _ in range(number_of_orders):
        order = Order(
            user_id=buyer.id,
            package_id=package.id,
            amount=package.price,
            currency=package.currency,
            status=OrderStatus.PENDING,
            affiliate_id=affiliate.id,
            commission_rate_snapshot=package.commission_rate,
        )
        db.add(order)
        await db.flush()
        await order_service.fulfill_paid_order(db, order.id)

    commissions = (
        await db.scalars(select(Commission).where(Commission.affiliate_id == affiliate.id))
    ).all()
    for commission in commissions:
        commission.status = CommissionStatus.APPROVED
    await setting_service.set_value(db, "min_payout", 10.0)
    await db.commit()
    return affiliate_user, affiliate, commissions


async def test_payout_bounded_by_balance_and_minimum(client, db_session) -> None:
    affiliate_user, affiliate, commissions = await approved_commissions_setup(db_session)
    assert len(commissions) == 2
    headers = auth_headers(affiliate_user)

    too_small = await client.post(
        "/api/v1/affiliate/payouts",
        headers=headers,
        json={"amount": "5.00", "method": "bank_transfer", "account_details": {"account": "1234567890"}},
    )
    assert too_small.status_code == 422
    assert too_small.json()["error"]["code"] == "validation_error"

    too_large = await client.post(
        "/api/v1/affiliate/payouts",
        headers=headers,
        json={"amount": "60.00", "method": "bank_transfer", "account_details": {"account": "1234567890"}},
    )
    assert too_large.status_code == 422
    assert too_large.json()["error"]["details"]["available_balance"] == "40.00"

    valid = await client.post(
        "/api/v1/affiliate/payouts",
        headers=headers,
        json={
            "amount": "25.00",
            "method": "bank_transfer",
            "account_details": {"bank": "Test Bank", "account": "1234567890"},
        },
    )
    assert valid.status_code == 201, valid.text
    payout_id = UUID(valid.json()["id"])

    second = await client.post(
        "/api/v1/affiliate/payouts",
        headers=headers,
        json={"amount": "20.00", "method": "bank_transfer", "account_details": {"account": "1234567890"}},
    )
    assert second.status_code == 422
    assert second.json()["error"]["details"]["available_balance"] == "15.00"

    stored = await db_session.get(PayoutRequest, payout_id)
    assert stored is not None
    assert stored.status == PayoutStatus.REQUESTED
    assert "1234567890" not in stored.account_details
    assert payout_service.account_details(stored)["account"] == "1234567890"

    stats = await client.get("/api/v1/affiliate/stats", headers=headers)
    assert stats.status_code == 200, stats.text
    assert stats.json()["available_balance"] == "15.00"
    assert stats.json()["reserved_balance"] == "25.00"

    affiliate_row = await db_session.get(Affiliate, affiliate.id)
    assert affiliate_row is not None


async def test_admin_approve_and_mark_paid_updates_commission_ledger(client, db_session) -> None:
    affiliate_user, affiliate, commissions = await approved_commissions_setup(db_session)
    admin = await create_user(db_session, "payout-admin@example.com", UserRole.ADMIN)
    admin_headers = auth_headers(admin)

    requested = await client.post(
        "/api/v1/affiliate/payouts",
        headers=auth_headers(affiliate_user),
        json={"amount": "25.00", "method": "bank_transfer", "account_details": {"account": "999000111"}},
    )
    assert requested.status_code == 201, requested.text
    payout_id = requested.json()["id"]

    approved = await client.post(
        f"/api/v1/admin/payouts/{payout_id}/approve?admin_note=Checked", headers=admin_headers
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"

    paid = await client.post(f"/api/v1/admin/payouts/{payout_id}/mark-paid", headers=admin_headers)
    assert paid.status_code == 200, paid.text
    assert paid.json()["status"] == "paid"

    paid_total = await db_session.scalar(
        select(func.coalesce(func.sum(Commission.amount), 0)).where(
            Commission.status == CommissionStatus.PAID
        )
    )
    assert paid_total == Decimal("20.00")

    allocated = await db_session.scalar(
        select(func.coalesce(func.sum(Commission.paid_amount), 0)).where(
            Commission.affiliate_id == affiliate.id
        )
    )
    assert allocated == Decimal("25.00")

    audit = await client.get("/api/v1/admin/audit-logs?entity=payout", headers=admin_headers)
    assert audit.status_code == 200, audit.text
    assert audit.json()["pagination"]["total"] == 2

    # Enrollments are unique per user/course, so two orders for the same bundle
    # keep a single active enrollment.
    enrollment_count = await db_session.scalar(select(func.count(Enrollment.id)))
    assert enrollment_count == 1


async def test_rejected_payout_releases_reserved_balance(client, db_session) -> None:
    affiliate_user, _, _ = await approved_commissions_setup(db_session)
    headers = auth_headers(affiliate_user)
    admin = await create_user(db_session, "reject-admin@example.com", UserRole.ADMIN)

    requested = await client.post(
        "/api/v1/affiliate/payouts",
        headers=headers,
        json={"amount": "25.00", "method": "bank_transfer", "account_details": {"account": "555444333"}},
    )
    assert requested.status_code == 201, requested.text
    payout_id = requested.json()["id"]

    rejected = await client.post(
        f"/api/v1/admin/payouts/{payout_id}/reject?admin_note=Invalid+account",
        headers=auth_headers(admin),
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == "rejected"

    again = await client.post(
        "/api/v1/affiliate/payouts",
        headers=headers,
        json={"amount": "25.00", "method": "bank_transfer", "account_details": {"account": "555444333"}},
    )
    assert again.status_code == 201, again.text
