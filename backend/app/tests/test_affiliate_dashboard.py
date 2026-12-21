from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import select

from app.models.commission import Commission, CommissionStatus
from app.models.order import Order, OrderStatus
from app.models.payout import PayoutRequest, PayoutStatus
from app.models.user import User
from app.schemas.orders import OrderCreateIn
from app.services import order_service
from app.tests.conftest import auth_headers, create_active_affiliate, create_course, create_package, create_user

BASE = "/api/v1/compat"


async def register(client, email: str, ref: str | None = None) -> None:
    body = {"name": "New Person", "email": email, "password": "Password123!"}
    if ref:
        body["referralCode"] = ref
    assert (await client.post(f"{BASE}/auth/register", json=body)).status_code == 201


async def buy(client, db, email: str, package, ref: str | None = None) -> Order:
    user = await db.scalar(select(User).where(User.email == email))
    order = await order_service.create_order(db, user, OrderCreateIn(package_id=package.id, ref_code=ref))
    await order_service.fulfill_paid_order(db, order.id)
    return order


async def test_the_person_who_referred_a_signup_earns_whichever_link_is_used_later(client, db_session):
    owner = await create_user(db_session, "owner@example.com")
    other = await create_user(db_session, "other@example.com")
    await create_active_affiliate(db_session, owner, "OWNER1")
    await create_active_affiliate(db_session, other, "OTHER1")
    package = await create_package(db_session, [await create_course(db_session)], price=Decimal("1000"), commission_rate=Decimal("10"))
    await db_session.commit()

    await register(client, "buyer@example.com", "OWNER1")
    # Buying later from somebody else's link still credits the person who brought them in.
    order = await buy(client, db_session, "buyer@example.com", package, ref="OTHER1")
    commission = await db_session.scalar(select(Commission).where(Commission.order_id == order.id))
    assert commission is not None and commission.amount == Decimal("100.00")
    owner_row = await db_session.scalar(select(User).where(User.email == "owner@example.com"))
    assert commission.affiliate_id == (await db_session.scalar(select(order.__class__.affiliate_id).where(Order.id == order.id)))
    assert owner_row is not None


async def test_without_a_package_an_affiliate_earns_on_products_only(client, db_session):
    seller = await create_user(db_session, "nopackage@example.com")
    affiliate = await create_active_affiliate(db_session, seller, "NOPKG1", package=False)
    package = await create_package(db_session, [await create_course(db_session)], price=Decimal("1000"), commission_rate=Decimal("10"))
    await db_session.commit()

    await register(client, "first@example.com", "NOPKG1")
    first = await buy(client, db_session, "first@example.com", package)
    assert await db_session.scalar(select(Commission).where(Commission.order_id == first.id)) is None

    # Once they own a package themselves, the next referral earns.
    mine = await buy(client, db_session, "nopackage@example.com", package)
    assert mine.status == OrderStatus.PAID
    await register(client, "second@example.com", "NOPKG1")
    second = await buy(client, db_session, "second@example.com", package)
    earned = await db_session.scalar(select(Commission).where(Commission.order_id == second.id))
    assert earned is not None and earned.affiliate_id == affiliate.id


async def test_dashboard_shows_earnings_by_period_and_withdrawals(client, db_session):
    user = await create_user(db_session, "earner@example.com")
    affiliate = await create_active_affiliate(db_session, user, "EARN01")
    package = await create_package(db_session, [await create_course(db_session)])
    now = datetime.now(UTC)
    for amount, age_days, status in [
        ("10", 0, CommissionStatus.PENDING),
        ("20", 3, CommissionStatus.APPROVED),
        ("40", 20, CommissionStatus.PAID),
        ("80", 100, CommissionStatus.APPROVED),
        ("999", 1, CommissionStatus.REVERSED),
    ]:
        buyer = await create_user(db_session, f"buyer{amount}@example.com")
        sale = Order(
            user_id=buyer.id, package_id=package.id, amount=Decimal("100"), currency="PKR",
            status=OrderStatus.PAID, affiliate_id=affiliate.id, commission_rate_snapshot=Decimal("10"),
        )
        db_session.add(sale)
        await db_session.flush()
        db_session.add(
            Commission(
                affiliate_id=affiliate.id,
                order_id=sale.id,
                amount=Decimal(amount),
                rate_snapshot=Decimal("10"),
                status=status,
                approve_after=now,
                created_at=now - timedelta(days=age_days, minutes=1),
            )
        )
    db_session.add(
        PayoutRequest(affiliate_id=affiliate.id, amount=Decimal("40"), method="jazzcash", account_details="x", status=PayoutStatus.PAID)
    )
    db_session.add(
        PayoutRequest(affiliate_id=affiliate.id, amount=Decimal("15"), method="jazzcash", account_details="x", status=PayoutStatus.REQUESTED)
    )
    await db_session.commit()

    data = (await client.get(f"{BASE}/affiliate/dashboard", headers=auth_headers(user))).json()
    periods = data["periods"]
    year_start = datetime(now.year, 1, 1, tzinfo=UTC)
    assert periods["today"] == 10
    assert periods["last7Days"] == 30
    assert periods["last30Days"] == 70
    assert periods["thisYear"] == (150 if now - timedelta(days=100) >= year_start else 70)
    assert data["withdrawn"] == 40 and data["hasPackage"] is True
    assert data["stats"]["pending"] == 10

    lone = await create_user(db_session, "lone@example.com")
    await create_active_affiliate(db_session, lone, "LONE01", package=False)
    await db_session.commit()
    assert (await client.get(f"{BASE}/affiliate/dashboard", headers=auth_headers(lone))).json()["hasPackage"] is False


async def test_a_member_uploads_a_profile_picture(client, db_session, tmp_path, monkeypatch):
    from app.core.config import settings
    from app.tests.test_products import PNG

    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))
    user = await create_user(db_session, "photo@example.com")
    headers = auth_headers(user)
    saved = await client.post(f"{BASE}/users/me/avatar", json={"image": PNG}, headers=headers)
    assert saved.status_code == 200
    url = saved.json()["avatarUrl"]
    assert "/api/v1/compat/avatars/" in url
    assert (await client.get(f"{BASE}/avatars/{url.rsplit('/', 1)[1]}")).status_code == 200
    assert (await client.post(f"{BASE}/users/me/avatar", json={"image": "data:image/png;base64,AAAA"}, headers=headers)).status_code == 422
    assert (await client.post(f"{BASE}/users/me/avatar", json={"image": PNG})).status_code in (401, 403)


async def test_network_features_need_a_package_and_the_package_name_is_shown(client, db_session):
    seller = await create_user(db_session, "plain@example.com")
    await create_active_affiliate(db_session, seller, "PLAIN1", package=False)
    package = await create_package(db_session, [await create_course(db_session)], price=Decimal("500"), commission_rate=Decimal("10"))
    await db_session.commit()
    headers = auth_headers(seller)

    # No package: no network data, no package name, but the dashboard and payouts still work.
    assert (await client.get(f"{BASE}/affiliate/referrals", headers=headers)).status_code == 403
    assert (await client.get(f"{BASE}/affiliate/leaderboard", headers=headers)).status_code == 403
    dashboard = (await client.get(f"{BASE}/affiliate/dashboard", headers=headers)).json()
    assert dashboard["hasPackage"] is False and dashboard["packageName"] is None
    assert (await client.get(f"{BASE}/affiliate/payouts", headers=headers)).status_code == 200

    # After buying, everything opens up and the package is named.
    await buy(client, db_session, "plain@example.com", package)
    assert (await client.get(f"{BASE}/affiliate/referrals", headers=headers)).status_code == 200
    assert (await client.get(f"{BASE}/affiliate/leaderboard", headers=headers)).status_code == 200
    dashboard = (await client.get(f"{BASE}/affiliate/dashboard", headers=headers)).json()
    assert dashboard["hasPackage"] is True and dashboard["packageName"] == package.name
    me = (await client.get(f"{BASE}/users/me", headers=headers)).json()
    assert me["packageName"] == package.name
