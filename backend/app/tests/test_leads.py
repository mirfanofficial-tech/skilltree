from app.api.v1 import compat_leads  # noqa: F401
from app.tests.conftest import auth_headers, create_user
from app.tests.test_product_orders import admin_headers

BASE = "/api/v1/compat"


async def test_popup_and_contact_form_reach_the_admin_leads_list(client, db_session):
    popup = {"name": "Ayesha Khan", "age": "22", "whatsapp": "+92 300 1234567", "profession": "Student", "message": "Want to learn"}
    assert (await client.post(f"{BASE}/leads", json=popup)).status_code == 201
    # A visitor with no way to be reached is turned away.
    assert (await client.post(f"{BASE}/leads", json={"name": "Nobody"})).status_code == 422
    sent = await client.post(
        f"{BASE}/contact", json={"name": "Bilal", "email": "bilal@example.com", "subject": "Hi", "message": "Question about a package"}
    )
    assert sent.status_code == 200

    admin = await admin_headers(db_session)
    data = (await client.get(f"{BASE}/admin/leads", headers=admin)).json()
    assert data["total"] == 2 and data["counts"]["new"] == 2
    by_name = {item["name"]: item for item in data["items"]}
    assert by_name["Ayesha Khan"]["source"] == "popup" and by_name["Ayesha Khan"]["whatsapp"] == "+92 300 1234567"
    assert by_name["Bilal"]["source"] == "contact"

    lead_id = by_name["Ayesha Khan"]["id"]
    done = await client.patch(
        f"{BASE}/admin/leads/{lead_id}", json={"status": "contacted", "staffNote": "Called, wants Gold"}, headers=admin
    )
    assert done.json()["status"] == "contacted" and done.json()["contactedAt"]
    assert (await client.patch(f"{BASE}/admin/leads/{lead_id}", json={"status": "bogus"}, headers=admin)).status_code == 422
    filtered = (await client.get(f"{BASE}/admin/leads", params={"status": "contacted", "search": "ayesha"}, headers=admin)).json()
    assert [item["name"] for item in filtered["items"]] == ["Ayesha Khan"]

    assert (await client.delete(f"{BASE}/admin/leads/{lead_id}", headers=admin)).status_code == 200
    assert (await client.get(f"{BASE}/admin/leads", headers=admin)).json()["total"] == 1


async def test_leads_are_for_admins_only(client, db_session):
    await client.post(f"{BASE}/leads", json={"name": "X", "email": "x@example.com"})
    assert (await client.get(f"{BASE}/admin/leads")).status_code in (401, 403)
    student = await create_user(db_session, email="stu@example.com")
    assert (await client.get(f"{BASE}/admin/leads", headers=auth_headers(student))).status_code == 403
