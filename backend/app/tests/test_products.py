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


async def category(client, admin, name, **changes):
    return await client.post(f"{BASE}/admin/product-categories", json={"name": name, **changes}, headers=admin)


async def test_categories_are_managed_and_shown_on_products(client, db_session):
    admin = await admin_headers(db_session)
    bags = (await category(client, admin, "Bags", sortOrder=2)).json()
    audio = (await category(client, admin, "Audio", sortOrder=1)).json()
    assert (await category(client, admin, "  bags ")).status_code == 409

    made = (await client.post(f"{BASE}/admin/products", json=product(categoryId=bags["id"]), headers=admin)).json()
    assert made["category"] == "Bags" and made["categoryId"] == bags["id"]
    listed = (await client.get(f"{BASE}/admin/product-categories", headers=admin)).json()
    assert [(item["name"], item["productCount"]) for item in listed] == [("Audio", 0), ("Bags", 1)]

    url = f"{BASE}/admin/product-categories/{bags['id']}"
    renamed = await client.put(url, json={"name": "Handbags", "sortOrder": 0}, headers=admin)
    assert renamed.json()["productCount"] == 1
    assert (await client.get(f"{BASE}/products")).json()[0]["category"] == "Handbags"
    assert (await client.put(url, json={"name": audio["name"]}, headers=admin)).status_code == 409

    assert (await client.delete(url, headers=admin)).status_code == 200
    left = (await client.get(f"{BASE}/products")).json()[0]
    assert left["category"] == "" and left["categoryId"] is None
    gone = await client.post(f"{BASE}/admin/products", json=product(categoryId=bags["id"]), headers=admin)
    assert gone.status_code == 422


async def test_photos_and_videos_can_be_links(client, db_session):
    admin = await admin_headers(db_session)
    images = ["https://cdn.example.com/a.jpg?w=800", "https://cdn.example.com/b"]
    videos = ["https://youtu.be/dQw4w9WgXcQ"]
    made = await client.post(f"{BASE}/admin/products", json=product(images=images, videos=videos), headers=admin)
    assert made.status_code == 201, made.text
    shown = (await client.get(f"{BASE}/products")).json()[0]
    assert [item["url"] for item in shown["images"]] == images
    assert [item["url"] for item in shown["videos"]] == videos

    for bad in (
        product(images=["http://cdn.example.com/a.jpg"]),
        product(images=["javascript:alert(1)"]),
        product(images=['https://cdn.example.com/"onerror="x']),
        product(videos=["data:video/mp4;base64,AAAA"]),
        product(videos=["0" * 32 + ".mp4"]),
        product(videos=["https://youtu.be/x"] * 6),
        product(images=["https://cdn.example.com/a.jpg"] * 11),
    ):
        assert (await client.post(f"{BASE}/admin/products", json=bad, headers=admin)).status_code == 422
    assert (await client.delete(f"{BASE}/admin/products/{made.json()['id']}", headers=admin)).status_code == 200


async def test_product_description_keeps_formatting_but_drops_scripts(client, db_session):
    admin = await admin_headers(db_session)
    text = '<p>Soft <strong>leather</strong></p><ul><li>Slim</li></ul><script>alert(1)</script><a href="javascript:alert(1)">x</a>'
    made = await client.post(f"{BASE}/admin/products", json=product(description=text), headers=admin)
    assert made.status_code == 201
    saved = made.json()["description"]
    assert "<strong>leather</strong>" in saved and "<li>Slim</li>" in saved
    assert "script" not in saved and "javascript:" not in saved

    policy = await client.post(
        f"{BASE}/admin/products", json=product(returnPolicy="<p>7 days <em>unused</em></p><script>x</script>"), headers=admin
    )
    assert "<em>unused</em>" in policy.json()["returnPolicy"] and "script" not in policy.json()["returnPolicy"]

    long = "<p>" + "word " * 3000 + "</p>"  # longer than the old 5000-character limit
    assert (await client.post(f"{BASE}/admin/products", json=product(description=long), headers=admin)).status_code == 201


async def test_shop_return_policy_is_written_by_admins_and_read_by_everyone(client, db_session):
    admin = await admin_headers(db_session)
    empty = (await client.get(f"{BASE}/shop-return-policy")).json()
    assert empty == {"html": "", "updatedAt": None}

    student = auth_headers(await create_user(db_session, email="shopper@example.com"))
    body = {"html": "<h2>Returns</h2><p>Within <strong>7 days</strong>.</p><script>x</script>"}
    assert (await client.put(f"{BASE}/admin/shop-return-policy", json=body)).status_code == 401
    assert (await client.put(f"{BASE}/admin/shop-return-policy", json=body, headers=student)).status_code == 403
    saved = await client.put(f"{BASE}/admin/shop-return-policy", json=body, headers=admin)
    assert saved.status_code == 200 and saved.json()["updatedAt"]

    shown = (await client.get(f"{BASE}/shop-return-policy")).json()["html"]
    assert "<strong>7 days</strong>" in shown and "<h2>Returns</h2>" in shown and "script" not in shown
    assert (await client.get(f"{BASE}/admin/shop-return-policy", headers=admin)).json()["html"] == shown
    assert (await client.get(f"{BASE}/admin/shop-return-policy", headers=student)).status_code == 403
