import pytest

from app.core.config import settings
from app.tests.conftest import create_course
from app.tests.test_product_orders import admin_headers
from app.tests.test_products import PNG

BASE = "/api/v1/compat"


@pytest.fixture(autouse=True)
def uploads(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))


async def test_course_thumbnail_by_link_or_upload(client, db_session):
    course = await create_course(db_session)
    await db_session.commit()
    admin = await admin_headers(db_session)
    url = f"{BASE}/admin/courses/{course.id}"

    # No thumbnail yet: the site falls back to its generated artwork.
    assert (await client.get(f"{BASE}/courses")).json()[0]["thumbnail"] == ""

    link = "https://images.example.com/course.jpg"
    saved = await client.put(url, json={"thumbnail": link}, headers=admin)
    assert saved.status_code == 200 and saved.json()["thumbnail"] == link
    assert (await client.get(f"{BASE}/courses")).json()[0]["thumbnail"] == link

    uploaded = await client.post(f"{BASE}/admin/course-images", json={"image": PNG}, headers=admin)
    assert uploaded.status_code == 201
    key = uploaded.json()["key"]
    saved = await client.put(url, json={"thumbnail": key}, headers=admin)
    assert saved.json()["thumbnail"].endswith(f"/course-images/{key}") and saved.json()["thumbnailKey"] == key
    assert (await client.get(f"{BASE}/course-images/{key}")).status_code == 200

    # Anything else is refused, and an empty value removes the thumbnail.
    assert (await client.put(url, json={"thumbnail": "http://insecure.example/a.jpg"}, headers=admin)).status_code == 422
    assert (await client.put(url, json={"thumbnail": "../../etc/passwd"}, headers=admin)).status_code == 422
    assert (await client.put(url, json={"thumbnail": ""}, headers=admin)).json()["thumbnail"] == ""


async def test_only_admins_upload_thumbnails_and_files_must_be_images(client, db_session):
    assert (await client.post(f"{BASE}/admin/course-images", json={"image": PNG})).status_code in (401, 403)
    admin = await admin_headers(db_session)
    bad = await client.post(f"{BASE}/admin/course-images", json={"image": "data:image/png;base64,AAAA"}, headers=admin)
    assert bad.status_code == 422
    assert (await client.get(f"{BASE}/course-images/{'0' * 32}.png")).status_code == 404


async def test_package_thumbnail_by_link_or_upload(client, db_session):
    from app.tests.conftest import create_package

    package = await create_package(db_session, [])
    await db_session.commit()
    admin = await admin_headers(db_session)
    url = f"{BASE}/admin/packages/{package.id}"

    assert (await client.get(f"{BASE}/admin/packages/{package.id}", headers=admin)).json()["thumbnail"] == ""

    link = "https://images.example.com/package.jpg"
    saved = await client.put(url, json={"thumbnail": link}, headers=admin)
    assert saved.status_code == 200 and saved.json()["thumbnail"] == link

    key = (await client.post(f"{BASE}/admin/course-images", json={"image": PNG}, headers=admin)).json()["key"]
    saved = await client.put(url, json={"thumbnail": key}, headers=admin)
    assert saved.json()["thumbnail"].endswith(f"/course-images/{key}") and saved.json()["thumbnailKey"] == key

    # Saving other fields leaves the picture alone; bad values are refused; empty removes it.
    assert (await client.put(url, json={"featured": True}, headers=admin)).json()["thumbnailKey"] == key
    assert (await client.put(url, json={"thumbnail": "http://insecure.example/a.jpg"}, headers=admin)).status_code == 422
    assert (await client.put(url, json={"thumbnail": ""}, headers=admin)).json()["thumbnail"] == ""


async def test_admin_moves_a_course_one_place_even_when_numbers_tie(client, db_session):
    first = await create_course(db_session, "alpha")
    second = await create_course(db_session, "beta")
    third = await create_course(db_session, "gamma")
    for course, title in ((first, "Alpha"), (second, "Beta"), (third, "Gamma")):
        course.title = title
    admin = await admin_headers(db_session)
    await db_session.commit()

    async def titles():
        rows = (await client.get(f"{BASE}/courses?pageSize=50")).json()
        return [row["title"] for row in rows if row["title"] in {"Alpha", "Beta", "Gamma"}]

    assert (await client.post(f"{BASE}/admin/courses/{third.id}/move", json={"direction": "up"}, headers=admin)).status_code == 200
    assert await titles() == ["Alpha", "Gamma", "Beta"]
    await client.post(f"{BASE}/admin/courses/{third.id}/move", json={"direction": "up"}, headers=admin)
    assert await titles() == ["Gamma", "Alpha", "Beta"]
    # The top course cannot go higher, and a bad direction is refused.
    await client.post(f"{BASE}/admin/courses/{third.id}/move", json={"direction": "up"}, headers=admin)
    assert await titles() == ["Gamma", "Alpha", "Beta"]
    assert (await client.post(f"{BASE}/admin/courses/{first.id}/move", json={"direction": "left"}, headers=admin)).status_code == 422
    assert second.id is not None
