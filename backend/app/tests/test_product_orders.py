from decimal import Decimal

import pytest

from app.core.config import settings
from app.models.product import Product
from app.models.user import UserRole
from app.tests.conftest import auth_headers, create_active_affiliate, create_user
from app.tests.test_products import PNG

BASE = "/api/v1/compat"


@pytest.fixture(autouse=True)
def uploads(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))


async def make_product(db, **changes):
    values = {
        "name": "Earbuds",
        "slug": "earbuds",
        "price": Decimal("2500"),
        "delivery_fee": Decimal("200"),
        "stock": 5,
        "commission_type": "percent",
        "commission_value": Decimal("10"),
        "images": [],
    }
    product = Product(**{**values, **changes})
    db.add(product)
    await db.commit()
    return product


def order(product, **changes):
    return {
        "productId": str(product.id),
        "quantity": 2,
        "name": "Ali Customer",
        "phone": "0300 1234567",
        "address": "House 1, Street 2",
        "city": "Lahore",
        "paymentMethod": "jazzcash",
        "paymentReference": "TID-1001",
        "receipt": PNG,
        **changes,
    }


async def admin_headers(db):
    return auth_headers(await create_user(db, email="desk@example.com", role=UserRole.ADMIN))


async def act(client, headers, order_id, action, **body):
    return await client.post(
        f"{BASE}/admin/product-orders/{order_id}/status", json={"action": action, **body}, headers=headers
    )


async def first_order(client, headers):
    return (await client.get(f"{BASE}/admin/product-orders", headers=headers)).json()["items"][0]


async def test_guest_orders_and_tracks_without_seeing_private_details(client, db_session):
    product = await make_product(db_session)
    placed = await client.post(f"{BASE}/shop-orders", json=order(product))
    assert placed.status_code == 201, placed.text
    assert placed.json()["total"] == 5200 and placed.json()["status"] == "pending"

    tracked = await client.post(
        f"{BASE}/shop-orders/track", json={"orderNumber": placed.json()["number"].lower(), "phone": "+92 300 1234567"}
    )
    assert tracked.status_code == 200
    assert not {"address", "commissionAmount", "affiliate", "phone"} & set(tracked.json())
    wrong = await client.post(
        f"{BASE}/shop-orders/track", json={"orderNumber": placed.json()["number"], "phone": "0311 0000000"}
    )
    assert wrong.status_code == 404


async def test_bad_orders_are_refused(client, db_session):
    product = await make_product(db_session)
    hidden = await make_product(db_session, slug="hidden", is_active=False)
    for body, expected in (
        (order(product, quantity=6), 409),
        (order(hidden), 404),
        (order(product, paymentMethod="gateway"), 422),
        (order(product, receipt="data:image/png;base64,aGVsbG8="), 422),
        (order(product, phone="abcdefgh"), 422),
    ):
        assert (await client.post(f"{BASE}/shop-orders", json=body)).status_code == expected

    assert (await client.post(f"{BASE}/shop-orders", json=order(product))).status_code == 201
    assert (await client.post(f"{BASE}/shop-orders", json=order(product))).status_code == 409  # reused reference


async def test_one_phone_cannot_flood_the_order_desk(client, db_session):
    product = await make_product(db_session, stock=100)
    codes = [
        (await client.post(f"{BASE}/shop-orders", json=order(product, paymentReference=f"TID-{n}"))).status_code
        for n in range(6)
    ]
    assert codes == [201] * 5 + [429]


async def test_order_desk_moves_stock_and_enforces_the_steps(client, db_session):
    product = await make_product(db_session)
    admin = await admin_headers(db_session)
    await client.post(f"{BASE}/shop-orders", json=order(product))
    row = await first_order(client, admin)
    assert (await client.get(f"{BASE}/admin/product-orders/{row['id']}/receipt", headers=admin)).json()[
        "image"
    ].startswith("data:image/png")

    assert (await act(client, admin, row["id"], "ship")).status_code == 409
    assert (await act(client, admin, row["id"], "confirm")).status_code == 200
    await db_session.refresh(product)
    assert product.stock == 3

    shipped = await act(client, admin, row["id"], "ship", courier="TCS", trackingNumber="77")
    assert shipped.json()["courier"] == "TCS"
    assert (await act(client, admin, row["id"], "deliver")).json()["deliveredAt"]
    assert (await act(client, admin, row["id"], "return")).status_code == 422  # needs a reason
    returned = await act(client, admin, row["id"], "return", note="Wrong colour")
    assert returned.json()["status"] == "returned"
    await db_session.refresh(product)
    assert product.stock == 5


async def test_confirm_is_refused_when_stock_has_run_out(client, db_session):
    product = await make_product(db_session)
    admin = await admin_headers(db_session)
    await client.post(f"{BASE}/shop-orders", json=order(product))
    product.stock = 1
    await db_session.commit()
    row = await first_order(client, admin)
    assert (await act(client, admin, row["id"], "confirm")).status_code == 409


async def test_affiliate_is_recorded_but_not_for_their_own_purchase(client, db_session):
    product = await make_product(db_session)
    admin = await admin_headers(db_session)
    user = await create_user(db_session, email="seller@example.com")
    await create_active_affiliate(db_session, user, "SELLER1")
    user.phone = "+923009999999"
    await db_session.commit()

    await client.post(f"{BASE}/shop-orders", json=order(product, affiliateCode="seller1"))
    credited = await first_order(client, admin)
    assert credited["affiliate"]["code"] == "SELLER1" and credited["commissionAmount"] == 500

    for number, changes in enumerate(({"phone": "0300 9999999"}, {"email": "seller@example.com"}, {"affiliateCode": "NOPE"})):
        body = order(product, paymentReference=f"OWN-{number}", **{"affiliateCode": "SELLER1", **changes})
        assert (await client.post(f"{BASE}/shop-orders", json=body)).status_code == 201
    found = (await client.get(f"{BASE}/admin/product-orders", headers=admin)).json()
    assert sum(1 for item in found["items"] if item["affiliate"]) == 1
    assert found["counts"] == {"pending": 4}


async def test_only_administrators_reach_the_order_desk(client, db_session):
    student = auth_headers(await create_user(db_session, email="nosy@example.com"))
    assert (await client.get(f"{BASE}/admin/product-orders", headers=student)).status_code == 403
    assert (await client.get(f"{BASE}/admin/product-orders")).status_code == 401
