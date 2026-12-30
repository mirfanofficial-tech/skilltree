from decimal import Decimal
from uuid import uuid4

import pytest

from app.core.config import settings
from app.models.product import Product
from app.models.user import UserRole
from app.services import setting_service
from app.tests.conftest import auth_headers, create_active_affiliate, create_user
from app.tests.test_products import PNG

BASE = "/api/v1/compat"


@pytest.fixture(autouse=True)
def uploads(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))


async def make_product(db, **changes):
    # Delivery is one charge per order, set in Admin > Settings.
    await setting_service.set_value(db, "shop_delivery_fee", 200)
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


def cart(*lines, **changes):
    body = order(lines[0][0], **changes)
    body.pop("productId")
    body.pop("quantity")
    return {**body, "items": [{"productId": str(product.id), "quantity": quantity} for product, quantity in lines]}


async def test_cart_order_holds_several_products(client, db_session):
    wallet = await make_product(db_session, name="Wallet", slug="wallet", price=Decimal("1000"), delivery_fee=Decimal("150"))
    belt = await make_product(db_session, name="Belt", slug="belt", price=Decimal("800"), delivery_fee=Decimal("250"), commission_value=Decimal("5"))
    admin = await admin_headers(db_session)
    user = await create_user(db_session, email="cartseller@example.com")
    await create_active_affiliate(db_session, user, "CARTSELL")

    # The same product twice becomes one line.
    body = cart((wallet, 1), (belt, 2), (wallet, 1), affiliateCode="CARTSELL")
    placed = await client.post(f"{BASE}/shop-orders", json=body)
    assert placed.status_code == 201, placed.text
    result = placed.json()
    assert [(line["name"], line["quantity"]) for line in result["items"]] == [("Belt", 2), ("Wallet", 2)]
    # 2 x 1000 + 2 x 800, with the single delivery charge from Settings.
    assert result["goodsTotal"] == 3600 and result["deliveryFee"] == 200 and result["total"] == 3800
    assert result["productName"] == "Belt + 1 more" and result["quantity"] == 4

    row = await first_order(client, admin)
    assert row["commissionAmount"] == 200 + 80  # 10% of 2000, 5% of 1600

    assert (await act(client, admin, row["id"], "confirm")).status_code == 200
    await db_session.refresh(wallet)
    await db_session.refresh(belt)
    assert (wallet.stock, belt.stock) == (3, 3)
    assert (await act(client, admin, row["id"], "cancel", note="Customer asked")).status_code == 200
    await db_session.refresh(wallet)
    await db_session.refresh(belt)
    assert (wallet.stock, belt.stock) == (5, 5)


async def test_cart_is_refused_when_any_product_is_short(client, db_session):
    wallet = await make_product(db_session, name="Wallet", slug="wallet")
    belt = await make_product(db_session, name="Belt", slug="belt", stock=1)
    refused = await client.post(f"{BASE}/shop-orders", json=cart((wallet, 1), (belt, 2)))
    assert refused.status_code == 409 and "Belt" in refused.json()["error"]["message"]
    assert (await client.post(f"{BASE}/shop-orders", json={**cart((wallet, 1)), "items": []})).status_code == 422


async def test_buyers_review_delivered_products_and_stars_reach_the_shop(client, db_session):
    wallet = await make_product(db_session, name="Wallet", slug="wallet")
    admin = await admin_headers(db_session)
    await client.post(f"{BASE}/shop-orders", json=cart((wallet, 2)))
    row = await first_order(client, admin)
    who = {"orderNumber": row["number"], "phone": "0300 1234567", "productId": str(wallet.id), "rating": 4, "comment": "Nice"}

    assert (await client.post(f"{BASE}/shop-orders/review", json=who)).status_code == 409  # not delivered yet
    for action in ("confirm", "ship", "deliver"):
        await act(client, admin, row["id"], action)
    assert (await client.post(f"{BASE}/shop-orders/review", json={**who, "phone": "0311 0000000"})).status_code == 404
    assert (await client.post(f"{BASE}/shop-orders/review", json={**who, "rating": 6})).status_code == 422
    assert (await client.post(f"{BASE}/shop-orders/review", json={**who, "productId": str(uuid4())})).status_code == 404

    made = await client.post(f"{BASE}/shop-orders/review", json=who)
    assert made.status_code == 201 and made.json()["reviewer"] == "Ali"
    assert (await client.post(f"{BASE}/shop-orders/review", json=who)).status_code == 409

    tracked = await client.post(f"{BASE}/shop-orders/track", json={"orderNumber": row["number"], "phone": "0300 1234567"})
    assert tracked.json()["items"][0]["reviewed"] is True

    listed = (await client.get(f"{BASE}/products")).json()[0]
    assert (listed["rating"], listed["reviewCount"], listed["sold"]) == (4, 1, 2)
    shown = (await client.get(f"{BASE}/products/wallet/reviews")).json()
    assert [item["comment"] for item in shown] == ["Nice"]
    assert "phone" not in shown[0]
    assert shown[0]["verified"] is True

    review_id = shown[0]["id"]
    assert (await client.post(f"{BASE}/admin/product-reviews/{review_id}/hide", json={"hidden": True}, headers=admin)).status_code == 200
    assert (await client.get(f"{BASE}/products/wallet/reviews")).json() == []
    assert (await client.get(f"{BASE}/products")).json()[0]["reviewCount"] == 0
    assert (await client.get(f"{BASE}/admin/product-reviews", headers=admin)).json()["items"][0]["isHidden"] is True
    assert (await client.get(f"{BASE}/admin/product-reviews")).status_code == 401


async def test_delivery_charge_comes_from_settings_once_per_order(client, db_session):
    wallet = await make_product(db_session, name="Wallet", slug="wallet", price=Decimal("1000"), delivery_fee=Decimal("999"))
    belt = await make_product(db_session, name="Belt", slug="belt", price=Decimal("800"))
    admin = await admin_headers(db_session)
    assert (await client.get(f"{BASE}/settings/public")).json()["deliveryFee"] == 200

    saved = await client.put(f"{BASE}/admin/settings", json={"deliveryFee": 350}, headers=admin)
    assert saved.status_code == 200 and saved.json()["deliveryFee"] == 350
    assert (await client.put(f"{BASE}/admin/settings", json={"deliveryFee": -1}, headers=admin)).status_code == 422
    assert (await client.get(f"{BASE}/settings/public")).json()["deliveryFee"] == 350

    placed = await client.post(f"{BASE}/shop-orders", json=cart((wallet, 1), (belt, 1)))
    assert placed.status_code == 201, placed.text
    assert placed.json()["deliveryFee"] == 350 and placed.json()["total"] == 2150


async def test_admin_writes_edits_and_removes_a_review_without_an_order(client, db_session):
    wallet = await make_product(db_session, name="Wallet", slug="wallet")
    admin = await admin_headers(db_session)
    body = {"productId": str(wallet.id), "reviewer": "Sana", "rating": 5, "comment": "Great", "createdAt": "2026-03-02T12:00:00Z"}

    assert (await client.post(f"{BASE}/admin/product-reviews", json=body)).status_code == 401
    assert (await client.post(f"{BASE}/admin/product-reviews", json={**body, "rating": 9}, headers=admin)).status_code == 422
    assert (await client.post(f"{BASE}/admin/product-reviews", json={**body, "productId": str(uuid4())}, headers=admin)).status_code == 404

    made = await client.post(f"{BASE}/admin/product-reviews", json=body, headers=admin)
    assert made.status_code == 201
    review = made.json()
    assert (review["orderNumber"], review["productName"], review["createdAt"][:10]) == ("", "Wallet", "2026-03-02")

    # Same product, same name twice is fine: no order ties them together.
    assert (await client.post(f"{BASE}/admin/product-reviews", json=body, headers=admin)).status_code == 201

    listed = (await client.get(f"{BASE}/products")).json()[0]
    assert (listed["rating"], listed["reviewCount"]) == (5, 2)

    edited = await client.put(f"{BASE}/admin/product-reviews/{review['id']}", json={**body, "rating": 3, "isHidden": True}, headers=admin)
    assert edited.status_code == 200 and edited.json()["rating"] == 3
    public = (await client.get(f"{BASE}/products/wallet/reviews")).json()
    assert [r["rating"] for r in public] == [5] and public[0]["verified"] is False
    assert (await client.put(f"{BASE}/admin/product-reviews/{uuid4()}", json=body, headers=admin)).status_code == 404

    page = (await client.get(f"{BASE}/admin/product-reviews", headers=admin)).json()
    assert page["total"] == 2 and {item["orderNumber"] for item in page["items"]} == {""}

    assert (await client.delete(f"{BASE}/admin/product-reviews/{review['id']}", headers=admin)).status_code == 200
    assert (await client.get(f"{BASE}/admin/product-reviews", headers=admin)).json()["total"] == 1
