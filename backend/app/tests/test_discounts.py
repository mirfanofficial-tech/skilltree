from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select

from app.models.commission import Commission
from app.models.order import Order
from app.tests.conftest import (
    RECEIPT,
    auth_headers,
    create_active_affiliate,
    create_course,
    create_package,
    create_user,
)
from app.tests.test_product_orders import admin_headers

BASE = "/api/v1/compat"


async def make_code(client, admin, **body):
    payload = {"code": "WELCOME10", "kind": "percent", "value": 10, **body}
    return await client.post(f"{BASE}/admin/discounts", json=payload, headers=admin)


async def test_admin_manages_codes_and_only_admins(client, db_session):
    admin = await admin_headers(db_session)
    assert (await client.get(f"{BASE}/admin/discounts")).status_code in (401, 403)
    made = await make_code(client, admin, code="welcome-10")
    assert made.status_code == 201 and made.json()["code"] == "WELCOME-10"
    assert (await make_code(client, admin, code="WELCOME-10")).status_code == 409
    assert (await make_code(client, admin, code="BAD", value=100)).status_code == 422
    assert (await make_code(client, admin, code="BAD2", kind="fixed", value=0)).status_code == 422
    listed = (await client.get(f"{BASE}/admin/discounts", headers=admin)).json()
    assert [row["code"] for row in listed] == ["WELCOME-10"]
    code_id = made.json()["id"]
    updated = await client.put(f"{BASE}/admin/discounts/{code_id}", json={"value": 25, "isActive": False}, headers=admin)
    assert updated.json()["value"] == 25 and updated.json()["isActive"] is False
    assert (await client.delete(f"{BASE}/admin/discounts/{code_id}", headers=admin)).status_code == 200


async def test_check_reports_each_reason(client, db_session):
    admin = await admin_headers(db_session)
    package = await create_package(db_session, [await create_course(db_session)], price=Decimal("1000"))
    other = await create_package(db_session, [], slug="bundle-two", price=Decimal("500"))
    await db_session.commit()
    await make_code(client, admin, code="TEN", value=10)
    await make_code(client, admin, code="FLAT", kind="fixed", value=250)
    await make_code(client, admin, code="OLD", value=10, expiresAt=(datetime.now(UTC) - timedelta(days=1)).isoformat())
    await make_code(client, admin, code="ONLYOTHER", value=10, packageId=str(other.id))
    await make_code(client, admin, code="ONCE", value=10, maxUses=1)

    async def check(code, pkg=package):
        return (await client.post(f"{BASE}/discounts/check", json={"code": code, "packageId": str(pkg.id)})).json()

    assert await check("ten") == {"valid": True, "code": "TEN", "discount": 100.0, "total": 900.0, "message": "Discount applied."}
    assert (await check("FLAT"))["total"] == 750.0
    assert "not valid" in (await check("NOPE"))["message"]
    assert "expired" in (await check("OLD"))["message"]
    assert "does not apply" in (await check("ONLYOTHER"))["message"]
    assert (await check("ONCE"))["valid"] is True


async def test_order_uses_discounted_total_commission_and_usage(client, db_session):
    sponsor = await create_user(db_session, "disc-sponsor@example.com")
    await create_active_affiliate(db_session, sponsor, "DISC01")
    buyer = await create_user(db_session, "disc-buyer@example.com")
    package = await create_package(db_session, [await create_course(db_session)], price=Decimal("1000"), commission_rate=Decimal("10"))
    await db_session.commit()
    admin = await admin_headers(db_session)
    await make_code(client, admin, code="ONCE", value=20, maxUses=1)

    body = {"packageId": str(package.id), "paymentMethod": "jazzcash", "proofUrl": RECEIPT, "paymentReference": "T1", "affiliateCode": "DISC01", "discountCode": "once"}
    placed = await client.post(f"{BASE}/orders", headers=auth_headers(buyer), json=body)
    assert placed.status_code == 201, placed.text
    assert placed.json()["amount"] == 800.0 and placed.json()["discountAmount"] == 200.0 and placed.json()["discountCode"] == "ONCE"

    approved = await client.post(f"{BASE}/admin/orders/{placed.json()['id']}/approve", headers=admin, json={})
    assert approved.status_code == 200
    commission = await db_session.scalar(select(Commission).join(Order, Order.id == Commission.order_id).where(Order.id == UUID(placed.json()["id"])))
    assert commission is not None and commission.amount == Decimal("80.00")

    # The single use is gone.
    again = await client.post(f"{BASE}/orders", headers=auth_headers(buyer), json={**body, "paymentReference": "T2"})
    assert again.status_code == 422 and "fully used" in again.text
