from decimal import Decimal
from uuid import UUID

from app.models.affiliate import Affiliate, AffiliateStatus
from app.models.order import Order, OrderStatus
from app.models.package import Package
from app.models.user import UserRole
from app.tests.conftest import buy_and_approve, create_course, create_package, create_user

BASE = "/api/v1/compat"


async def test_leaderboard_requires_affiliate_account(client, db_session):
    await create_user(db_session, "board-student@example.com", UserRole.STUDENT)
    await db_session.commit()
    assert (await client.get(f"{BASE}/affiliate/leaderboard")).status_code == 401

    login = await client.post(
        f"{BASE}/auth/login", json={"email": "board-student@example.com", "password": "password123"}
    )
    headers = {"Authorization": f"Bearer {login.json()['tokens']['accessToken']}"}
    assert (await client.get(f"{BASE}/affiliate/leaderboard", headers=headers)).status_code == 403

    assert (await client.post(f"{BASE}/users/me/become-affiliate", headers=headers)).status_code == 201
    # An affiliate without a package has no network, so no leaderboard either.
    assert (await client.get(f"{BASE}/affiliate/leaderboard", headers=headers)).status_code == 403
    from app.tests.test_affiliate_dashboard import buy

    package = await create_package(db_session, [await create_course(db_session)])
    await db_session.commit()
    await buy(client, db_session, "board-student@example.com", package)
    response = await client.get(f"{BASE}/affiliate/leaderboard", headers=headers)
    assert response.status_code == 200
    assert response.json() == {"last7Days": [], "last30Days": [], "allTime": []}


async def test_referrals_show_and_search_buyer_details(client, db_session):
    seller = await create_user(db_session, "board-seller@example.com", UserRole.STUDENT)
    await db_session.commit()

    async def sign_in(email):
        login = await client.post(f"{BASE}/auth/login", json={"email": email, "password": "password123"})
        return {"Authorization": f"Bearer {login.json()['tokens']['accessToken']}"}

    headers = await sign_in(seller.email)
    profile = (await client.post(f"{BASE}/users/me/become-affiliate", headers=headers)).json()
    affiliate = await db_session.get(Affiliate, UUID(profile["id"]))
    affiliate.status = AffiliateStatus.ACTIVE
    package = Package(name="Starter", slug="board-starter", price=Decimal("1000"), commission_rate=Decimal("20"))
    db_session.add(package)
    await db_session.flush()
    # Earning on package sales needs a package of their own.
    db_session.add(
        Order(user_id=seller.id, package_id=package.id, amount=Decimal("0.00"), currency="PKR", status=OrderStatus.PAID)
    )
    await create_user(db_session, "board-buyer@example.com", UserRole.STUDENT)
    await db_session.commit()

    await buy_and_approve(
        client,
        db_session,
        await sign_in("board-buyer@example.com"),
        {"packageId": str(package.id), "affiliateCode": profile["code"]},
    )

    found = (await client.get(f"{BASE}/affiliate/referrals?search=board-buyer", headers=headers)).json()
    assert found["total"] == 1
    assert found["items"][0]["buyerEmail"] == "board-buyer@example.com"
    assert (await client.get(f"{BASE}/affiliate/referrals?search=nobody", headers=headers)).json()["total"] == 0

    board = (await client.get(f"{BASE}/affiliate/leaderboard", headers=headers)).json()
    assert [len(board[key]) for key in ("last7Days", "last30Days", "allTime")] == [1, 1, 1]
    assert board["allTime"][0]["totalSales"] == 1000
    assert board["last7Days"][0]["totalSales"] == 1000
    assert "email" not in board["last7Days"][0]
    assert board["last7Days"][0]["avatarUrl"] is None


async def test_profile_picture_is_saved_and_validated(client, db_session):
    await create_user(db_session, "board-avatar@example.com", UserRole.STUDENT)
    await db_session.commit()
    login = await client.post(
        f"{BASE}/auth/login", json={"email": "board-avatar@example.com", "password": "password123"}
    )
    headers = {"Authorization": f"Bearer {login.json()['tokens']['accessToken']}"}

    async def save(avatar):
        return await client.patch(f"{BASE}/users/me", json={"avatarUrl": avatar}, headers=headers)

    assert (await save("https://example.com/me.png")).json()["avatarUrl"] == "https://example.com/me.png"
    assert (await save("javascript:alert(1)")).status_code == 422
    assert (await save("")).json()["avatarUrl"] is None
