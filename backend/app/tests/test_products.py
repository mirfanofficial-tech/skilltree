import base64

import pytest

from app.core.config import settings
from app.models.user import UserRole
from app.tests.conftest import auth_headers, create_user

PNG = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 20).decode()
BASE = "/api/v1/compat"


@pytest.fixture(autouse=True)
def uploads(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))
    return tmp_path


def product(**changes):
    return {
        "name": "Wireless Earbuds",
        "category": "Electronics",
        "price": 2500,
        "deliveryFee": 200,
        "stock": 10,
        "commissionType": "percent",
        "commissionValue": 15,
        **changes,
    }


async def admin_headers(db_session):
    return auth_headers(await create_user(db_session, email="shop-admin@example.com", role=UserRole.ADMIN))


async def test_catalog_is_public_but_hides_commission_and_inactive_products(client, db_session):
    admin = await admin_headers(db_session)
    first = (await client.post(f"{BASE}/admin/products", json=product(), headers=admin)).json()
    await client.post(f"{BASE}/admin/products", json=product(name="Hidden", isActive=False), headers=admin)
    assert first["commissionValue"] == 15

    shown = (await client.get(f"{BASE}/products")).json()
    assert [item["name"] for item in shown] == ["Wireless Earbuds"]
    detail = (await client.get(f"{BASE}/products/{first['slug']}")).json()
    for item in (shown[0], detail):
        assert "commissionValue" not in item and "commissionType" not in item
    assert (await client.get(f"{BASE}/products/hidden")).status_code == 404


async def test_shared_links_keep_working_after_a_rename(client, db_session):
    admin = await admin_headers(db_session)
    first = (await client.post(f"{BASE}/admin/products", json=product(), headers=admin)).json()
    twin = (await client.post(f"{BASE}/admin/products", json=product(), headers=admin)).json()
    assert (first["slug"], twin["slug"]) == ("wireless-earbuds", "wireless-earbuds-2")

    changed = await client.put(f"{BASE}/admin/products/{first['id']}", json=product(name="New name"), headers=admin)
    assert changed.json()["slug"] == "wireless-earbuds"


async def test_bad_values_are_refused(client, db_session):
    admin = await admin_headers(db_session)
    for bad in (
        product(price=0),
        product(commissionValue=101),
        product(commissionType="fixed", commissionValue=2501),
        product(stock=-1),
        product(images=["../../secret.png"]),
    ):
        assert (await client.post(f"{BASE}/admin/products", json=bad, headers=admin)).status_code == 422


async def test_photos_are_checked_served_and_removed(client, db_session, uploads):
    admin = await admin_headers(db_session)
    fake = "data:image/png;base64," + base64.b64encode(b"<html></html>").decode()
    assert (await client.post(f"{BASE}/admin/product-images", json={"image": fake}, headers=admin)).status_code == 422

    photo = (await client.post(f"{BASE}/admin/product-images", json={"image": PNG}, headers=admin)).json()
    created = (await client.post(f"{BASE}/admin/products", json=product(images=[photo["key"]]), headers=admin)).json()
    served = await client.get(f"{BASE}/product-images/{photo['key']}")
    assert served.status_code == 200 and served.headers["content-type"] == "image/png"

    await client.delete(f"{BASE}/admin/products/{created['id']}", headers=admin)
    assert not (uploads / "products" / photo["key"]).exists()


async def test_only_administrators_manage_products(client, db_session):
    student = auth_headers(await create_user(db_session, email="shopper@example.com"))
    assert (await client.get(f"{BASE}/admin/products", headers=student)).status_code == 403
    assert (await client.post(f"{BASE}/admin/products", json=product(), headers=student)).status_code == 403
    assert (await client.post(f"{BASE}/admin/product-images", json={"image": PNG})).status_code == 401
