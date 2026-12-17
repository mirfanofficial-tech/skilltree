import hashlib
import hmac
import json
from decimal import Decimal
from uuid import UUID

import pytest
from sqlalchemy import select

from app.core.config import settings
from app.models.commission import Commission
from app.models.order import Order, OrderStatus
from app.services import safepay_service
from app.tests.conftest import auth_headers, create_active_affiliate, create_course, create_package, create_user
from app.tests.test_product_orders import act, admin_headers, first_order, make_product, order

BASE = "/api/v1/compat"
HOOK = f"{BASE}/payments/safepay/webhook"


@pytest.fixture
def safepay(monkeypatch):
    """Safepay switched on, with its network calls replaced by a fake that remembers what it was asked."""
    monkeypatch.setattr(settings, "SAFEPAY_API_KEY", "sec_test")
    monkeypatch.setattr(settings, "SAFEPAY_SECRET_KEY", "secret_test")
    monkeypatch.setattr(settings, "SAFEPAY_WEBHOOK_SECRET", "hook_secret")
    monkeypatch.setattr(settings, "SITE_URL", "https://shop.example")
    state = {"calls": [], "paid": set()}

    async def fake(method, path, body=None):
        state["calls"].append((method, path, body))
        if path == "/order/payments/v3/":
            return {"tracker": {"token": f"track_{len(state['calls'])}"}}
        if path == "/client/passport/v1/token":
            return "tbt_token"
        tracker = path.rsplit("/", 1)[-1]
        return {"tracker": {"state": "TRACKER_ENDED" if tracker in state["paid"] else "TRACKER_STARTED"}}

    monkeypatch.setattr(safepay_service, "_call", fake)
    return state


def signed(event: dict, secret: str = "hook_secret") -> tuple[bytes, dict[str, str]]:
    body = json.dumps(event).encode()
    signature = hmac.new(secret.encode(), body, hashlib.sha512).hexdigest()
    return body, {"X-SFPY-SIGNATURE": signature, "Content-Type": "application/json"}


def paid_event(tracker: str, amount: int) -> dict:
    return {"type": "payment.succeeded", "data": {"tracker": tracker, "state": "TRACKER_ENDED", "amount": amount}}


async def methods(client) -> dict:
    return {item["id"]: item for item in (await client.get(f"{BASE}/settings/public")).json()["paymentMethods"]}


async def test_online_payment_is_offered_only_when_set_up(client, safepay, monkeypatch):
    assert "gateway" in await methods(client)
    monkeypatch.setattr(settings, "SAFEPAY_SECRET_KEY", "")
    assert "gateway" not in await methods(client)


async def test_shop_order_is_paid_online_and_confirmed_by_the_webhook(client, db_session, safepay):
    product = await make_product(db_session)
    admin = await admin_headers(db_session)
    seller = await create_user(db_session, email="onlineseller@example.com")
    await create_active_affiliate(db_session, seller, "ONLINE1")

    body = order(product, paymentMethod="gateway", affiliateCode="ONLINE1")
    body.pop("receipt")
    body.pop("paymentReference")
    placed = await client.post(f"{BASE}/shop-orders", json=body)
    assert placed.status_code == 201, placed.text
    result = placed.json()
    assert result["status"] == "unpaid" and result["total"] == 5200
    assert result["checkoutUrl"].startswith("https://sandbox.api.getsafepay.com/embedded/?")
    assert "tbt=tbt_token" in result["checkoutUrl"] and "tracker=track_" in result["checkoutUrl"]
    # Paisa, and our own order reference travels with the payment.
    create = next(call for call in safepay["calls"] if call[1] == "/order/payments/v3/")
    assert create[2]["amount"] == 520000 and create[2]["metadata"]["order_id"] == f"shop:{result['number']}"

    row = await first_order(client, admin)
    tracker = row["paymentReference"]
    await db_session.refresh(product)
    assert product.stock == 5  # nothing is taken until it is paid

    # Wrong signature, wrong amount, and a failed attempt all change nothing.
    raw, headers = signed(paid_event(tracker, 520000), secret="someone else")
    assert (await client.post(HOOK, content=raw, headers=headers)).status_code == 403
    raw, headers = signed(paid_event(tracker, 100))
    assert (await client.post(HOOK, content=raw, headers=headers)).status_code == 422
    raw, headers = signed({"type": "payment.failed", "data": {"tracker": tracker, "state": "TRACKER_ENDED"}})
    assert (await client.post(HOOK, content=raw, headers=headers)).json()["ignored"] is True
    assert (await first_order(client, admin))["status"] == "unpaid"

    raw, headers = signed(paid_event(tracker, 520000))
    assert (await client.post(HOOK, content=raw, headers=headers)).status_code == 200
    assert (await client.post(HOOK, content=raw, headers=headers)).status_code == 200  # sent twice
    done = await first_order(client, admin)
    assert done["status"] == "confirmed" and done["commissionAmount"] == 500
    await db_session.refresh(product)
    assert product.stock == 3  # taken once only
    assert len((await db_session.scalars(select(Commission))).all()) == 1


async def test_buyer_return_is_checked_with_safepay(client, db_session, safepay):
    product = await make_product(db_session)
    admin = await admin_headers(db_session)
    body = order(product, paymentMethod="gateway")
    body.pop("receipt")
    body.pop("paymentReference")
    number = (await client.post(f"{BASE}/shop-orders", json=body)).json()["number"]
    tracker = (await first_order(client, admin))["paymentReference"]
    confirm = {"kind": "shop", "ref": number}

    # Coming back without having paid proves nothing.
    assert (await client.post(f"{BASE}/payments/safepay/confirm", json=confirm)).json()["paid"] is False
    safepay["paid"].add(tracker)
    assert (await client.post(f"{BASE}/payments/safepay/confirm", json=confirm)).json()["paid"] is True
    assert (await first_order(client, admin))["status"] == "confirmed"

    # A new payment link can be made only while the order still waits for payment.
    again = await client.post(f"{BASE}/shop-orders/pay", json={"orderNumber": number, "phone": "0300 1234567"})
    assert again.status_code == 409


async def test_paid_online_but_out_of_stock_is_left_for_the_admin(client, db_session, safepay):
    product = await make_product(db_session)
    admin = await admin_headers(db_session)
    body = order(product, paymentMethod="gateway")
    body.pop("receipt")
    body.pop("paymentReference")
    await client.post(f"{BASE}/shop-orders", json=body)
    tracker = (await first_order(client, admin))["paymentReference"]
    product.stock = 0
    await db_session.commit()

    raw, headers = signed(paid_event(tracker, 520000))
    assert (await client.post(HOOK, content=raw, headers=headers)).status_code == 200
    held = await first_order(client, admin)
    assert held["status"] == "pending" and "ran out of stock" in held["statusNote"]
    assert (await act(client, admin, held["id"], "confirm")).status_code == 409


async def test_online_payment_needs_no_receipt_but_manual_still_does(client, db_session, safepay):
    product = await make_product(db_session)
    body = order(product)
    body.pop("receipt")
    assert (await client.post(f"{BASE}/shop-orders", json=body)).status_code == 422


async def test_course_order_is_paid_online_and_unlocks_the_course(client, db_session, safepay):
    buyer = await create_user(db_session, email="onlinebuyer@example.com")
    course = await create_course(db_session, "online-course")
    package = await create_package(db_session, [course], slug="online-bundle", price="100.00")
    headers = auth_headers(buyer)

    placed = await client.post(
        f"{BASE}/orders", json={"packageId": str(package.id), "paymentMethod": "gateway"}, headers=headers
    )
    assert placed.status_code == 201, placed.text
    result = placed.json()
    assert result["status"] == "pending" and result["paymentMethod"] == "gateway"
    assert "/embedded/?" in result["checkoutUrl"]
    tracker = result["paymentReference"]

    raw, hook_headers = signed(paid_event(tracker, 5))  # far less than the price
    assert (await client.post(HOOK, content=raw, headers=hook_headers)).status_code == 422

    raw, hook_headers = signed(paid_event(tracker, 10000))
    assert (await client.post(HOOK, content=raw, headers=hook_headers)).status_code == 200
    stored = await db_session.get(Order, UUID(result["id"]))
    await db_session.refresh(stored)
    assert stored.status == OrderStatus.PAID
    assert stored.amount == Decimal("100.00")


async def test_course_order_fails_cleanly_when_the_payment_service_is_down(client, db_session, safepay, monkeypatch):
    buyer = await create_user(db_session, email="unlucky@example.com")
    course = await create_course(db_session, "down-course")
    package = await create_package(db_session, [course], slug="down-bundle", price="100.00")

    async def down(*args, **kwargs):
        raise safepay_service.GatewayError("The payment service could not be reached. Please try again.")

    monkeypatch.setattr(safepay_service, "_call", down)
    refused = await client.post(
        f"{BASE}/orders", json={"packageId": str(package.id), "paymentMethod": "gateway"}, headers=auth_headers(buyer)
    )
    assert refused.status_code == 502
    stuck = (await db_session.scalars(select(Order))).all()
    assert [item.status for item in stuck] == [OrderStatus.FAILED]


def test_the_signature_check_accepts_only_the_real_secret(monkeypatch):
    monkeypatch.setattr(settings, "SAFEPAY_WEBHOOK_SECRET", "hook_secret")
    raw, headers = signed({"a": 1})
    assert safepay_service.valid_signature(raw, headers["X-SFPY-SIGNATURE"])
    assert not safepay_service.valid_signature(raw, "")
    assert not safepay_service.valid_signature(raw + b" ", headers["X-SFPY-SIGNATURE"])
    monkeypatch.setattr(settings, "SAFEPAY_WEBHOOK_SECRET", "")
    assert not safepay_service.valid_signature(raw, headers["X-SFPY-SIGNATURE"])
    assert safepay_service.to_minor(Decimal("2500.50")) == 250050
