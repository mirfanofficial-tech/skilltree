import hashlib
import hmac
import json
from uuid import UUID

from sqlalchemy import func, select

from app.core.config import settings
from app.models.commission import Commission
from app.models.enrollment import Enrollment
from app.models.order import Order, OrderStatus
from app.models.payment import Payment
from app.tests.conftest import (
    auth_headers,
    create_active_affiliate,
    create_course,
    create_package,
    create_user,
)


def signed_webhook(payload: dict) -> tuple[bytes, dict[str, str]]:
    body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    signature = hmac.new(settings.WEBHOOK_SECRET.encode("utf-8"), body, hashlib.sha256).hexdigest()
    return body, {
        "Content-Type": "application/json",
        "X-Webhook-Signature": f"sha256={signature}",
    }


async def create_pending_order(client, db_session, ref_code: str = "WEBHOOK20"):
    buyer = await create_user(db_session, "webhook-buyer@example.com")
    affiliate_user = await create_user(db_session, "webhook-affiliate@example.com", full_name="Webhook")
    affiliate = await create_active_affiliate(db_session, affiliate_user, ref_code)
    course = await create_course(db_session, "webhook-course")
    package = await create_package(db_session, [course], slug="webhook-bundle", price="100.00")

    response = await client.post(
        "/api/v1/orders",
        headers=auth_headers(buyer),
        json={"package_id": str(package.id), "ref_code": ref_code},
    )
    assert response.status_code == 201, response.text
    return UUID(response.json()["id"]), buyer, affiliate


async def test_webhook_is_idempotent(client, db_session) -> None:
    order_id, buyer, affiliate = await create_pending_order(client, db_session)
    payload = {
        "event": "payment.succeeded",
        "order_id": str(order_id),
        "gateway_ref": "gw-idempotent-1",
        "status": "succeeded",
        "amount": "100.00",
    }
    body, headers = signed_webhook(payload)

    first = await client.post("/api/v1/payments/webhook", content=body, headers=headers)
    assert first.status_code == 200, first.text
    assert first.json()["status"] == "paid"

    second = await client.post("/api/v1/payments/webhook", content=body, headers=headers)
    assert second.status_code == 200, second.text

    enrollment_count = await db_session.scalar(
        select(func.count(Enrollment.id)).where(Enrollment.order_id == order_id)
    )
    commission_count = await db_session.scalar(
        select(func.count(Commission.id)).where(Commission.order_id == order_id)
    )
    payment_count = await db_session.scalar(
        select(func.count(Payment.id)).where(Payment.order_id == order_id)
    )
    assert enrollment_count == 1
    assert commission_count == 1
    assert payment_count == 1

    commission = await db_session.scalar(select(Commission).where(Commission.order_id == order_id))
    assert commission.affiliate_id == affiliate.id
    assert str(commission.amount) == "20.00"
    assert str(commission.rate_snapshot) == "20.00"

    order = await db_session.get(Order, order_id)
    assert order.status == OrderStatus.PAID
    assert order.user_id == buyer.id


async def test_webhook_rejects_bad_signature(client, db_session) -> None:
    order_id, _, _ = await create_pending_order(client, db_session, "BADSIG20")
    payload = {
        "order_id": str(order_id),
        "gateway_ref": "gw-bad-signature",
        "status": "succeeded",
    }
    body, _ = signed_webhook(payload)

    response = await client.post(
        "/api/v1/payments/webhook",
        content=body,
        headers={"Content-Type": "application/json", "X-Webhook-Signature": "sha256=deadbeef"},
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"

    order = await db_session.get(Order, order_id)
    assert order.status == OrderStatus.PENDING


async def test_webhook_rejects_amount_mismatch(client, db_session) -> None:
    order_id, _, _ = await create_pending_order(client, db_session, "AMOUNT20")
    payload = {
        "order_id": str(order_id),
        "gateway_ref": "gw-amount-mismatch",
        "status": "succeeded",
        "amount": "999.00",
    }
    body, headers = signed_webhook(payload)

    response = await client.post("/api/v1/payments/webhook", content=body, headers=headers)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"

    order = await db_session.get(Order, order_id)
    assert order.status == OrderStatus.PENDING
    enrollment_count = await db_session.scalar(
        select(func.count(Enrollment.id)).where(Enrollment.order_id == order_id)
    )
    assert enrollment_count == 0


async def test_failed_webhook_marks_order_failed(client, db_session) -> None:
    order_id, _, _ = await create_pending_order(client, db_session, "FAILED20")
    payload = {
        "order_id": str(order_id),
        "gateway_ref": "gw-failed",
        "status": "failed",
    }
    body, headers = signed_webhook(payload)

    response = await client.post("/api/v1/payments/webhook", content=body, headers=headers)
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "failed"

    order = await db_session.get(Order, order_id)
    assert order.status == OrderStatus.FAILED
