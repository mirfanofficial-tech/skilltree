from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.core.config import settings
from app.models.commission import Commission, CommissionStatus
from app.models.referral_click import ReferralClick
from app.services import commission_service, payout_service, rank_service
from app.tests.conftest import auth_headers, create_active_affiliate, create_user
from app.tests.test_product_orders import act, admin_headers, first_order, make_product, order

BASE = "/api/v1/compat"


@pytest.fixture(autouse=True)
def uploads(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))


async def sale(client, db):
    """A product ordered through an affiliate's link, not yet checked."""
    product = await make_product(db)
    admin = await admin_headers(db)
    user = await create_user(db, email="seller@example.com")
    affiliate = await create_active_affiliate(db, user, "SELLER1")
    await db.commit()
    await client.post(f"{BASE}/shop-orders", json=order(product, affiliateCode="SELLER1"))
    row = await first_order(client, admin)
    return product, admin, user, affiliate, row["id"]


async def commission_of(db, affiliate):
    row = await db.scalar(select(Commission).where(Commission.affiliate_id == affiliate.id))
    if row is not None:
        await db.refresh(row)
    return row


async def make_due(db, commission):
    commission.approve_after = datetime.now(UTC) - timedelta(minutes=1)
    await db.commit()


async def test_commission_waits_for_delivery_then_can_be_withdrawn(client, db_session):
    _, admin, _, affiliate, order_id = await sale(client, db_session)
    assert await commission_of(db_session, affiliate) is None

    await act(client, admin, order_id, "confirm")
    commission = await commission_of(db_session, affiliate)
    assert commission.amount == Decimal("500.00") and commission.status == CommissionStatus.PENDING

    # The refund window cannot start before the parcel arrives.
    await make_due(db_session, commission)
    assert await commission_service.approve_due(db_session) == 0

    await act(client, admin, order_id, "ship")
    await act(client, admin, order_id, "deliver")
    commission = await commission_of(db_session, affiliate)
    assert commission.approve_after.replace(tzinfo=UTC) > datetime.now(UTC) + timedelta(days=1)
    await make_due(db_session, commission)
    assert await commission_service.approve_due(db_session) == 1
    assert (await payout_service.balances(db_session, affiliate.id))["available_balance"] == Decimal("500.00")
    # Goods count toward rank; the delivery charge does not.
    assert await rank_service.personal_sales(db_session, affiliate.id) == Decimal("5000.00")


@pytest.mark.parametrize("action", ["cancel", "return"])
async def test_closed_orders_take_the_commission_back(client, db_session, action):
    _, admin, _, affiliate, order_id = await sale(client, db_session)
    await act(client, admin, order_id, "confirm")
    if action == "return":
        await act(client, admin, order_id, "ship")
    await act(client, admin, order_id, action, note="Changed mind")
    assert (await commission_of(db_session, affiliate)).status == CommissionStatus.REVERSED
    assert await rank_service.personal_sales(db_session, affiliate.id) == Decimal("0.00")


async def test_affiliate_sees_their_sales_without_private_customer_details(client, db_session):
    product, admin, user, affiliate, order_id = await sale(client, db_session)
    for slug in ("earbuds", None, "no-such-product"):
        await client.post(f"{BASE}/referral/click", json={"code": "SELLER1", "productSlug": slug})
    assert len((await db_session.scalars(select(ReferralClick))).all()) == 3
    await act(client, admin, order_id, "confirm")

    data = (await client.get(f"{BASE}/affiliate/shop", headers=auth_headers(user))).json()
    # All referral links count in the total; the product only gets its own clicks.
    assert data["summary"]["clicks"] == 3 and data["summary"]["orders"] == 1
    assert data["products"][0]["clicks"] == 1
    assert data["summary"]["pending"] == 500
    assert data["products"][0]["commissionPerUnit"] == 250 and data["products"][0]["units"] == 2
    row = data["sales"][0]
    assert row["customerName"] == "Ali Customer" and row["city"] == "Lahore"
    assert not {"phone", "address", "email", "paymentReference"} & set(row)

    board = (await client.get(f"{BASE}/affiliate/leaderboard", headers=auth_headers(user))).json()
    assert board["allTime"][0]["totalSales"] == 5000 and board["last7Days"][0]["totalSales"] == 5000
    dashboard = (await client.get(f"{BASE}/affiliate/dashboard", headers=auth_headers(user))).json()
    assert dashboard["stats"]["pending"] == 500 and dashboard["stats"]["purchases"] == 1
    assert dashboard["recentReferrals"][0]["packageName"] == "Earbuds × 2"
    # "My Affiliates" is about members who bought packages.
    members = (await client.get(f"{BASE}/affiliate/referrals", headers=auth_headers(user))).json()
    assert members["items"] == []


async def test_only_active_affiliates_see_the_selling_page(client, db_session):
    student = await create_user(db_session, email="plain@example.com")
    await db_session.commit()
    assert (await client.get(f"{BASE}/affiliate/shop", headers=auth_headers(student))).status_code == 403


async def test_product_commission_has_its_own_summary_and_works_without_a_package(client, db_session):
    _, admin, user, affiliate, order_id = await sale(client, db_session)
    await act(client, admin, order_id, "confirm")
    headers = auth_headers(user)

    got = await client.get(f"{BASE}/affiliate/commissions", params={"kind": "product"}, headers=headers)
    assert got.status_code == 200
    body = got.json()
    assert body["kind"] == "product"
    assert body["earnings"]["pending"] == 500 and body["earnings"]["total"] == 500
    assert body["periods"]["total"] == 500
    assert len(body["items"]) == 1 and body["items"][0]["commission"] == 500

    # The package view is separate: it holds no product sales.
    pkg = await client.get(f"{BASE}/affiliate/commissions", params={"kind": "package"}, headers=headers)
    assert pkg.status_code == 200 and pkg.json()["items"] == [] and pkg.json()["earnings"]["total"] == 0

    # Without a package, product commission still works and the package view is closed.
    plain = await create_user(db_session, email="plain@example.com")
    await create_active_affiliate(db_session, plain, "PLAIN1", package=False)
    await db_session.commit()
    plain_headers = auth_headers(plain)
    assert (await client.get(f"{BASE}/affiliate/commissions", params={"kind": "product"}, headers=plain_headers)).status_code == 200
    assert (await client.get(f"{BASE}/affiliate/commissions", params={"kind": "package"}, headers=plain_headers)).status_code == 403
    assert (await client.get(f"{BASE}/affiliate/commissions", params={"kind": "bogus"}, headers=headers)).status_code == 422
