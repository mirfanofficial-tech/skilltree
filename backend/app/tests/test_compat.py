from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select

from app.core.config import settings
from app.models.commission import Commission, CommissionStatus
from app.models.enrollment import Enrollment
from app.models.user import UserRole
from app.tests.conftest import (
    auth_headers,
    create_active_affiliate,
    create_course,
    create_package,
    create_user,
)


async def test_compat_gateway_purchase_creates_commission_and_enrollment(client, db_session) -> None:
    affiliate_user = await create_user(
        db_session,
        "compat-affiliate@example.com",
        full_name="Affiliate Owner",
    )
    await create_active_affiliate(db_session, affiliate_user, "COMPAT20")
    admin = await create_user(db_session, "compat-admin@example.com", UserRole.ADMIN)
    course = await create_course(db_session, "compat-course")
    package = await create_package(
        db_session,
        [course],
        slug="compat-bundle",
        price=Decimal("200.00"),
        commission_rate=Decimal("20.00"),
    )
    await db_session.commit()

    registered = await client.post(
        "/api/v1/compat/auth/register",
        json={
            "name": "Referral Buyer",
            "email": "compat-buyer@example.com",
            "password": "password123",
            "referral_code": "COMPAT20",
        },
    )
    assert registered.status_code == 201, registered.text
    body = registered.json()
    assert body["user"]["name"] == "Referral Buyer"
    headers = {"Authorization": f"Bearer {body['tokens']['accessToken']}"}

    catalog = await client.get("/api/v1/compat/packages")
    assert catalog.status_code == 200, catalog.text
    assert catalog.json()["items"][0]["commissionPercent"] == 20.0

    order_response = await client.post(
        "/api/v1/compat/orders",
        headers=headers,
        json={
            "packageId": str(package.id),
            "paymentMethod": "gateway",
            "affiliateCode": "COMPAT20",
            "notes": "Paid with demo card",
        },
    )
    assert order_response.status_code == 201, order_response.text
    order = order_response.json()
    assert order["status"] == "paid"
    assert order["affiliateCode"] == "COMPAT20"
    assert order["commissionAmount"] == 40.0

    commission = await db_session.scalar(
        select(Commission).where(Commission.order_id == UUID(order["id"]))
    )
    assert commission is not None
    assert commission.amount == Decimal("40.00")
    assert commission.status == CommissionStatus.PENDING

    enrollment = await db_session.scalar(
        select(Enrollment).where(Enrollment.user_id == UUID(body["user"]["id"]))
    )
    assert enrollment is not None

    dashboard = await client.get(
        "/api/v1/compat/affiliate/dashboard", headers=auth_headers(affiliate_user)
    )
    assert dashboard.status_code == 200, dashboard.text
    data = dashboard.json()
    assert data["stats"]["purchases"] == 1
    assert data["stats"]["pending"] == 40.0
    assert data["recentReferrals"][0]["commission"] == 40.0

    admin_dashboard = await client.get(
        "/api/v1/compat/admin/dashboard", headers=auth_headers(admin)
    )
    assert admin_dashboard.status_code == 200, admin_dashboard.text
    assert admin_dashboard.json()["revenue"] == 200.0
    assert admin_dashboard.json()["topAffiliates"][0]["earnings"] == 40.0


async def test_compat_bank_transfer_waits_for_admin_approval(client, db_session) -> None:
    affiliate_user = await create_user(db_session, "compat-affiliate-2@example.com")
    await create_active_affiliate(db_session, affiliate_user, "BANK20")
    admin = await create_user(db_session, "compat-admin-2@example.com", UserRole.ADMIN)
    buyer = await create_user(db_session, "compat-buyer-2@example.com")
    course = await create_course(db_session, "compat-course-2")
    package = await create_package(db_session, [course], slug="compat-bundle-2")
    await db_session.commit()

    pending = await client.post(
        "/api/v1/compat/orders",
        headers=auth_headers(buyer),
        json={
            "packageId": str(package.id),
            "paymentMethod": "bank_transfer",
            "affiliateCode": "BANK20",
            "paymentReference": "BANK-REF-1",
            "proofUrl": "proofs/receipt.png",
        },
    )
    assert pending.status_code == 201, pending.text
    order_id = pending.json()["id"]
    assert pending.json()["status"] == "pending"
    assert pending.json()["commissionAmount"] == 0.0
    assert await db_session.scalar(select(Commission)) is None

    approved = await client.post(
        f"/api/v1/compat/admin/orders/{order_id}/approve",
        headers=auth_headers(admin),
        json={"notes": "Verified receipt"},
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"
    commission = await db_session.scalar(select(Commission))
    assert commission is not None
    assert commission.status == CommissionStatus.PENDING
    assert commission.amount == Decimal("20.00")


async def test_compat_wallet_payments_wait_for_admin_approval(client, db_session) -> None:
    affiliate_user = await create_user(db_session, "compat-affiliate-wallet@example.com")
    await create_active_affiliate(db_session, affiliate_user, "WALLET20")
    admin = await create_user(db_session, "compat-admin-wallet@example.com", UserRole.ADMIN)
    buyer = await create_user(db_session, "compat-buyer-wallet@example.com")
    course = await create_course(db_session, "compat-course-wallet")
    package = await create_package(db_session, [course], slug="compat-bundle-wallet")
    await db_session.commit()

    for method in ("jazzcash", "easypaisa"):
        pending = await client.post(
            "/api/v1/compat/orders",
            headers=auth_headers(buyer),
            json={
                "packageId": str(package.id),
                "paymentMethod": method,
                "affiliateCode": "WALLET20",
                "paymentReference": f"{method.upper()}-REF-1",
                "proofUrl": "proofs/wallet.png",
            },
        )
        assert pending.status_code == 201, pending.text
        body = pending.json()
        assert body["status"] == "pending"
        assert body["paymentMethod"] == method
        assert body["commissionAmount"] == 0.0

        approved = await client.post(
            f"/api/v1/compat/admin/orders/{body['id']}/approve",
            headers=auth_headers(admin),
            json={"notes": f"Verified {method}"},
        )
        assert approved.status_code == 200, approved.text
        assert approved.json()["status"] == "approved"
        assert approved.json()["paymentMethod"] == method

    commissions = (await db_session.scalars(select(Commission))).all()
    assert len(commissions) == 2
    assert all(commission.status == CommissionStatus.PENDING for commission in commissions)


async def test_compat_rejects_invalid_or_duplicate_payment_details(client, db_session) -> None:
    buyer = await create_user(db_session, "compat-buyer-details@example.com")
    course = await create_course(db_session, "compat-course-details")
    package = await create_package(db_session, [course], slug="compat-bundle-details")
    await db_session.commit()

    invalid = await client.post(
        "/api/v1/compat/orders",
        headers=auth_headers(buyer),
        json={"packageId": str(package.id), "paymentMethod": "paypal"},
    )
    assert invalid.status_code in {400, 422}

    payload = {
        "packageId": str(package.id),
        "paymentMethod": "jazzcash",
        "paymentReference": "SHARED-TID-1",
        "proofUrl": "proofs/one.png",
    }
    first = await client.post("/api/v1/compat/orders", headers=auth_headers(buyer), json=payload)
    assert first.status_code == 201, first.text

    duplicate = await client.post(
        "/api/v1/compat/orders",
        headers=auth_headers(buyer),
        json={**payload, "paymentMethod": "easypaisa"},
    )
    assert duplicate.status_code == 409, duplicate.text


async def test_compat_public_settings_exposes_manual_payment_destinations(client, monkeypatch) -> None:
    monkeypatch.setattr(settings, "JAZZCASH_ACCOUNT_NAME", "Wallet Owner")
    monkeypatch.setattr(settings, "JAZZCASH_NUMBER", "0300 1234567")
    monkeypatch.setattr(settings, "EASYPAISA_ACCOUNT_NAME", "")
    monkeypatch.setattr(settings, "EASYPAISA_NUMBER", "")
    monkeypatch.setattr(settings, "BANK_ACCOUNT_TITLE", "")
    monkeypatch.setattr(settings, "BANK_ACCOUNT_NUMBER", "")
    monkeypatch.setattr(settings, "BANK_NAME", "")

    response = await client.get("/api/v1/compat/settings/public")
    assert response.status_code == 200
    methods = {method["type"]: method for method in response.json()["paymentMethods"]}
    assert methods["jazzcash"]["accountName"] == "Wallet Owner"
    assert methods["jazzcash"]["accountNumber"] == "0300 1234567"
    # Blank destinations are omitted so checkout hides the whole block.
    assert "accountNumber" not in methods["easypaisa"]
    assert "accountNumber" not in methods["bank_transfer"]
    assert "bankName" not in methods["bank_transfer"]


async def test_compat_admin_can_approve_due_commissions(client, db_session) -> None:
    affiliate_user = await create_user(
        db_session,
        "approve-affiliate@example.com",
        full_name="Approve Affiliate",
    )
    await create_active_affiliate(db_session, affiliate_user, "APPROVE20")
    admin = await create_user(db_session, "approve-admin@example.com", UserRole.ADMIN)
    buyer = await create_user(db_session, "approve-buyer@example.com")
    course = await create_course(db_session, "approve-course")
    package = await create_package(
        db_session,
        [course],
        slug="approve-bundle",
        price=Decimal("100.00"),
        commission_rate=Decimal("20.00"),
    )
    await db_session.commit()

    order = await client.post(
        "/api/v1/compat/orders",
        headers=auth_headers(buyer),
        json={
            "packageId": str(package.id),
            "paymentMethod": "gateway",
            "affiliateCode": "APPROVE20",
        },
    )
    assert order.status_code == 201, order.text

    commission = await db_session.scalar(select(Commission))
    assert commission is not None
    commission.approve_after = datetime.now(UTC) - timedelta(seconds=1)
    await db_session.commit()

    forbidden = await client.post(
        "/api/v1/compat/admin/commissions/approve-due",
        headers=auth_headers(buyer),
    )
    assert forbidden.status_code == 403

    approved = await client.post(
        "/api/v1/compat/admin/commissions/approve-due",
        headers=auth_headers(admin),
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["approved"] >= 1

    await db_session.refresh(commission)
    assert commission.status == CommissionStatus.APPROVED
