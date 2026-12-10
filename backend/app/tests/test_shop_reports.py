import base64

from app.models.admin_role import AdminRole
from app.models.user import UserRole
from app.tests.conftest import auth_headers, create_active_affiliate, create_user
from app.tests.test_product_orders import BASE, act, admin_headers, make_product, order, uploads  # noqa: F401
from app.tests.test_products import PNG

OTHER_PNG = "data:image/png;base64," + base64.b64encode(base64.b64decode(PNG.split(",")[1]) + b"x").decode()


async def listed(client, headers):
    """The desk's orders by payment reference."""
    data = (await client.get(f"{BASE}/admin/product-orders", headers=headers)).json()
    return {item["paymentReference"]: item for item in data["items"]}


async def place(client, product, reference, **changes):
    response = await client.post(f"{BASE}/shop-orders", json=order(product, paymentReference=reference, **changes))
    assert response.status_code == 201, response.text
    return response.json()


async def test_desk_warns_about_reused_receipts_and_repeat_phones(client, db_session):
    product = await make_product(db_session)
    admin = await admin_headers(db_session)
    first = await place(client, product, "TID-1")
    assert (await listed(client, admin))["TID-1"]["warnings"] == []

    await place(client, product, "TID-2", phone="+92 300 1234567")
    await place(client, product, "TID-3", receipt=OTHER_PNG)
    rows = await listed(client, admin)
    copied = rows["TID-2"]["warnings"][0]
    assert "same receipt image" in copied and first["number"] in copied
    assert not any("receipt" in text for text in rows["TID-3"]["warnings"])
    assert "3 orders from this phone number within 24 hours." in rows["TID-3"]["warnings"]

    await act(client, admin, rows["TID-1"]["id"], "reject", note="No such payment")
    after = (await client.get(f"{BASE}/admin/product-orders/{rows['TID-3']['id']}", headers=admin)).json()
    assert "Other orders from this phone number that were rejected or returned: 1." in after["warnings"]

    # The customer's own view never mentions any of it.
    tracked = await client.post(
        f"{BASE}/shop-orders/track", json={"orderNumber": first["number"], "phone": "0300 1234567"}
    )
    assert "warnings" not in tracked.json()


async def test_desk_warns_about_self_orders(client, db_session):
    product = await make_product(db_session)
    admin = await admin_headers(db_session)
    user = await create_user(db_session, email="seller@example.com")
    user.phone = "0345 7654321"
    await create_active_affiliate(db_session, user, "SELLER1")
    await db_session.commit()

    await place(client, product, "TID-1", affiliateCode="SELLER1", phone="0345 7654321", receipt=PNG)
    await place(client, product, "TID-2", affiliateCode="SELLER1", name=user.full_name.upper(), receipt=OTHER_PNG)
    rows = await listed(client, admin)
    assert rows["TID-1"]["affiliate"] is None
    assert "The buyer used their own referral link, so no commission was given." in rows["TID-1"]["warnings"]
    assert any("same name as the affiliate" in text for text in rows["TID-2"]["warnings"])


async def test_reports_add_up(client, db_session):
    product = await make_product(db_session, stock=20)
    admin = await admin_headers(db_session)
    user = await create_user(db_session, email="seller@example.com")
    await create_active_affiliate(db_session, user, "SELLER1")
    await db_session.commit()
    for reference in ("TID-1", "TID-2", "TID-3"):
        await place(client, product, reference, affiliateCode="SELLER1")
    rows = await listed(client, admin)
    for reference in ("TID-1", "TID-2"):
        for action in ("confirm", "ship", "deliver"):
            await act(client, admin, rows[reference]["id"], action)
    await act(client, admin, rows["TID-2"]["id"], "return", note="Damaged", restock=False)

    data = (await client.get(f"{BASE}/admin/shop-reports?days=30", headers=admin)).json()
    summary = data["summary"]
    assert summary["orders"] == 3 and summary["sales"] == 5000 and summary["delivery"] == 200
    assert summary["returned"] == 1 and summary["returnRate"] == 50
    assert summary["statuses"] == {"delivered": 1, "returned": 1, "pending": 1}
    assert data["products"][0]["units"] == 2 and data["products"][0]["commission"] == 500
    assert data["affiliates"][0]["code"] == "SELLER1" and data["affiliates"][0]["sales"] == 5000
    assert data["owed"] == [{**data["owed"][0], "pending": 500, "approved": 0}]

    overview = (await client.get(f"{BASE}/admin/dashboard", headers=admin)).json()
    assert overview["productSales"] == 5000 and overview["pendingProductOrders"] == 1


async def test_reports_need_the_overview_permission(client, db_session):
    role = AdminRole(name="Packing", permissions=["product_orders.view", "product_orders.manage"])
    db_session.add(role)
    await db_session.flush()
    clerk = await create_user(db_session, email="clerk@example.com", role=UserRole.ADMIN)
    clerk.is_super_admin = False
    clerk.admin_role_id = role.id
    await db_session.commit()
    assert (await client.get(f"{BASE}/admin/shop-reports", headers=auth_headers(clerk))).status_code == 403
    assert (await client.get(f"{BASE}/admin/product-orders", headers=auth_headers(clerk))).status_code == 200
    assert (await client.get(f"{BASE}/admin/shop-reports")).status_code == 401
