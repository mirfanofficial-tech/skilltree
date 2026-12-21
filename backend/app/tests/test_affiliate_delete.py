from decimal import Decimal

from sqlalchemy import select

from app.models.affiliate import Affiliate
from app.models.user import User
from app.tests.conftest import auth_headers, create_active_affiliate, create_course, create_package, create_user
from app.tests.test_affiliate_dashboard import buy, register
from app.tests.test_product_orders import admin_headers

BASE = "/api/v1/compat"


async def test_admin_deletes_an_affiliate_without_history(client, db_session):
    member = await create_user(db_session, "gone@example.com")
    affiliate = await create_active_affiliate(db_session, member, "GONE01", package=False)
    await db_session.commit()
    await register(client, "invited@example.com", "GONE01")
    admin = await admin_headers(db_session)

    # Only admins may delete.
    assert (await client.delete(f"{BASE}/admin/affiliates/{affiliate.id}", headers=auth_headers(member))).status_code == 403
    assert (await client.delete(f"{BASE}/admin/affiliates/{affiliate.id}", headers=admin)).json() == {"deleted": True}

    db_session.expire_all()
    assert await db_session.scalar(select(Affiliate).where(Affiliate.referral_code == "GONE01")) is None
    # The person keeps their login, and the people they invited lose the sponsor.
    assert await db_session.scalar(select(User).where(User.email == "gone@example.com")) is not None
    invited = await db_session.scalar(select(User).where(User.email == "invited@example.com"))
    assert invited is not None and invited.referred_by_affiliate_id is None
    assert (await client.delete(f"{BASE}/admin/affiliates/{affiliate.id}", headers=admin)).status_code == 404


async def test_affiliate_with_commissions_cannot_be_deleted(client, db_session):
    member = await create_user(db_session, "kept@example.com")
    affiliate = await create_active_affiliate(db_session, member, "KEPT01")
    package = await create_package(db_session, [await create_course(db_session)], price=Decimal("1000"), commission_rate=Decimal("10"))
    await db_session.commit()
    await register(client, "buyer-kept@example.com", "KEPT01")
    await buy(client, db_session, "buyer-kept@example.com", package)
    admin = await admin_headers(db_session)

    blocked = await client.delete(f"{BASE}/admin/affiliates/{affiliate.id}", headers=admin)
    assert blocked.status_code == 409 and "Suspend" in blocked.text
    assert await db_session.scalar(select(Affiliate).where(Affiliate.referral_code == "KEPT01")) is not None
