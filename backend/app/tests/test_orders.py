from uuid import UUID

from app.tests.conftest import (
    auth_headers,
    create_active_affiliate,
    create_course,
    create_package,
    create_user,
)


async def test_create_order_snapshots_referral_and_package_rate(client, db_session) -> None:
    buyer = await create_user(db_session, "buyer@example.com")
    affiliate_user = await create_user(db_session, "affiliate-owner@example.com", full_name="Jordan")
    affiliate = await create_active_affiliate(db_session, affiliate_user, "JORDAN20")
    course = await create_course(db_session, "order-course")
    package = await create_package(db_session, [course], slug="order-bundle", price="100.00")

    response = await client.post(
        "/api/v1/orders",
        headers=auth_headers(buyer),
        json={"package_id": str(package.id), "ref_code": "jordan20"},
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["status"] == "pending"
    assert body["amount"] == "100.00"
    assert body["affiliate_id"] == str(affiliate.id)
    assert body["commission_rate_snapshot"] == "20.00"

    detail = await client.get(f"/api/v1/orders/{body['id']}", headers=auth_headers(buyer))
    assert detail.status_code == 200, detail.text
    assert detail.json()["id"] == body["id"]


async def test_invalid_referral_code_is_rejected(client, db_session) -> None:
    buyer = await create_user(db_session, "ref-buyer@example.com")
    course = await create_course(db_session, "ref-course")
    package = await create_package(db_session, [course], slug="ref-bundle")

    response = await client.post(
        "/api/v1/orders",
        headers=auth_headers(buyer),
        json={"package_id": str(package.id), "ref_code": "NOTREAL"},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


async def test_self_referral_earns_no_commission(client, db_session) -> None:
    from sqlalchemy import select

    from app.models.commission import Commission
    from app.models.order import Order
    from app.services import order_service

    affiliate_user = await create_user(db_session, "self-affiliate@example.com", full_name="Self User")
    await create_active_affiliate(db_session, affiliate_user, "SELF20")
    course = await create_course(db_session, "self-course")
    package = await create_package(db_session, [course], slug="self-bundle")

    response = await client.post(
        "/api/v1/orders",
        headers=auth_headers(affiliate_user),
        json={"package_id": str(package.id), "ref_code": "SELF20"},
    )
    assert response.status_code == 201, response.text
    assert response.json()["affiliate_id"] is None

    order_id = UUID(response.json()["id"])
    await order_service.fulfill_paid_order(db_session, order_id)

    order = await db_session.get(Order, order_id)
    commission = await db_session.scalar(select(Commission).where(Commission.order_id == order_id))
    assert order.status == "paid"
    assert commission is None


async def test_user_cannot_view_another_users_order(client, db_session) -> None:
    from app.tests.conftest import create_paid_order

    owner = await create_user(db_session, "order-owner@example.com")
    stranger = await create_user(db_session, "order-stranger@example.com")
    course = await create_course(db_session, "private-course")
    package = await create_package(db_session, [course], slug="private-bundle")
    order = await create_paid_order(db_session, owner, package)

    response = await client.get(f"/api/v1/orders/{order.id}", headers=auth_headers(stranger))
    assert response.status_code == 403
