from app.models.user import UserRole
from app.tests.conftest import auth_headers, create_user

BASE = "/api/v1/compat"


async def _headers(client, db_session, email: str, role: UserRole) -> dict[str, str]:
    await create_user(db_session, email, role)
    await db_session.commit()
    response = await client.post(f"{BASE}/auth/login", json={"email": email, "password": "password123"})
    return {"Authorization": f"Bearer {response.json()['tokens']['accessToken']}"}


async def test_admin_manages_content_and_public_sees_active_only(client, db_session):
    admin = await _headers(client, db_session, "content-admin@example.com", UserRole.ADMIN)
    payloads = {
        "reviews": {"name": "Sam", "quote": "Great course", "rating": 4},
        "team": {"name": "Alex", "role": "Trainer", "tags": ["SEO"]},
        "faqs": {"question": "Why?", "answer": "Because."},
    }
    for path, payload in payloads.items():
        created = await client.post(f"{BASE}/admin/{path}", json=payload, headers=admin)
        assert created.status_code == 201, created.text
        item_id = created.json()["id"]
        assert len((await client.get(f"{BASE}/{path}")).json()) == 1

        hidden = await client.put(
            f"{BASE}/admin/{path}/{item_id}", json={**payload, "isActive": False}, headers=admin
        )
        assert hidden.status_code == 200, hidden.text
        assert (await client.get(f"{BASE}/{path}")).json() == []
        assert len((await client.get(f"{BASE}/admin/{path}", headers=admin)).json()) == 1

        assert (await client.delete(f"{BASE}/admin/{path}/{item_id}", headers=admin)).status_code == 200
        assert (await client.get(f"{BASE}/admin/{path}", headers=admin)).json() == []


async def test_reviews_can_be_written_or_video(client, db_session):
    # A token issued directly, so this test does not use up the shared login limit.
    boss = await create_user(db_session, "video-admin@example.com", UserRole.ADMIN)
    await db_session.commit()
    admin = auth_headers(boss)
    url = f"{BASE}/admin/reviews"
    video = {"name": "Sam", "videoUrl": "https://youtu.be/abcdefghijk"}
    assert (await client.post(url, json=video, headers=admin)).status_code == 201
    assert (await client.post(url, json={"name": "Alex", "quote": "Great"}, headers=admin)).status_code == 201
    for bad in ({"name": "Empty"}, {"name": "Bad", "videoUrl": "javascript:alert(1)"}):
        assert (await client.post(url, json=bad, headers=admin)).status_code == 422, bad
    shown = (await client.get(f"{BASE}/reviews")).json()
    assert sorted(item["videoUrl"] for item in shown) == ["", "https://youtu.be/abcdefghijk"]


async def test_community_links_accept_only_web_addresses(client, db_session):
    admin = await _headers(client, db_session, "community-admin@example.com", UserRole.ADMIN)
    url = f"{BASE}/admin/community"
    base = {"platform": "youtube", "label": "YouTube"}
    assert (await client.post(url, json=base, headers=admin)).status_code == 201
    good = await client.post(url, json={**base, "url": "https://youtube.com/@example"}, headers=admin)
    assert good.status_code == 201, good.text
    for bad in ({"url": "javascript:alert(1)"}, {"platform": "myspace"}):
        assert (await client.post(url, json={**base, **bad}, headers=admin)).status_code == 422
    assert len((await client.get(f"{BASE}/community")).json()) == 2


async def test_content_admin_routes_reject_students_and_bad_input(client, db_session):
    student = await _headers(client, db_session, "content-student@example.com", UserRole.STUDENT)
    admin = await _headers(client, db_session, "content-admin2@example.com", UserRole.ADMIN)
    payload = {"question": "Why?", "answer": "Because."}
    assert (await client.post(f"{BASE}/admin/faqs", json=payload)).status_code == 401
    assert (await client.post(f"{BASE}/admin/faqs", json=payload, headers=student)).status_code == 403
    blank = await client.post(f"{BASE}/admin/faqs", json={"question": "  ", "answer": "x"}, headers=admin)
    assert blank.status_code == 422
    missing = await client.delete(f"{BASE}/admin/faqs/not-an-id", headers=admin)
    assert missing.status_code == 404


async def test_team_member_picture_is_a_link_or_upload_and_shows_a_full_address(client, db_session):
    boss = await create_user(db_session, "team-admin@example.com", UserRole.ADMIN)
    await db_session.commit()
    admin = auth_headers(boss)
    url = f"{BASE}/admin/team"
    base = {"name": "Alex", "role": "Trainer"}

    plain = await client.post(url, json=base, headers=admin)
    assert plain.status_code == 201 and plain.json()["photo"] == "" and plain.json()["photoKey"] == ""

    linked = await client.post(url, json={**base, "photoKey": "https://example.com/a.jpg"}, headers=admin)
    assert linked.status_code == 201 and linked.json()["photo"] == "https://example.com/a.jpg"

    name = "0123456789abcdef0123456789abcdef.png"
    uploaded = await client.post(url, json={**base, "photoKey": name}, headers=admin)
    assert uploaded.status_code == 201
    assert uploaded.json()["photo"].endswith(f"/api/v1/compat/course-images/{name}")
    # The public list carries the same address.
    assert any(item["photo"].endswith(name) for item in (await client.get(f"{BASE}/team")).json())

    for bad in ("javascript:alert(1)", "http://example.com/a.jpg", "../../etc/passwd"):
        assert (await client.post(url, json={**base, "photoKey": bad}, headers=admin)).status_code == 422, bad
