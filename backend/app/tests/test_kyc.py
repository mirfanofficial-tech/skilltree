import base64

from sqlalchemy import select

from app.models.kyc import KycSubmission
from app.models.user import UserRole
from app.tests.conftest import auth_headers, create_active_affiliate, create_user

BASE = "/api/v1/compat"
IMAGE = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n-test").decode()
FORM = {
    "fullName": "Test Member",
    "idNumber": "3520112345671",
    "dateOfBirth": "1995-04-12",
    "phone": "03001234567",
    "address": "House 1, Street 2",
    "city": "Lahore",
    "idFront": IMAGE,
    "idBack": IMAGE,
    "selfie": IMAGE,
}


async def test_withdrawal_needs_approved_kyc(client, db_session):
    member = await create_user(db_session, "kyc-member@example.com")
    admin = await create_user(db_session, "kyc-admin@example.com", UserRole.ADMIN)
    await create_active_affiliate(db_session, member, kyc=False)
    await db_session.commit()
    mine, boss = auth_headers(member), auth_headers(admin)
    payout = {"amount": 100, "method": "JazzCash", "accountDetails": "0300 0000000"}

    blocked = await client.post(f"{BASE}/affiliate/payouts", json=payout, headers=mine)
    assert blocked.status_code == 403
    assert "KYC" in blocked.json()["error"]["message"]

    assert (await client.get(f"{BASE}/kyc", headers=mine)).json()["status"] == "not_submitted"
    submitted = await client.post(f"{BASE}/kyc", json=FORM, headers=mine)
    assert submitted.status_code == 201, submitted.text
    assert submitted.json()["status"] == "pending"
    assert (await client.post(f"{BASE}/kyc", json=FORM, headers=mine)).status_code == 409

    # Nothing personal is stored in readable form.
    stored = await db_session.scalar(select(KycSubmission))
    assert "35201" not in stored.details and not stored.id_front.startswith("data:")

    item = (await client.get(f"{BASE}/admin/kyc?status=pending", headers=boss)).json()["items"][0]
    url = f"{BASE}/admin/kyc/{item['id']}"
    detail = (await client.get(url, headers=boss)).json()
    assert detail["idNumber"] == "35201-1234567-1" and detail["idFront"] == IMAGE
    assert (await client.patch(url, json={"status": "rejected"}, headers=boss)).status_code == 422
    assert (await client.patch(url, json={"status": "rejected", "note": "Blurry"}, headers=boss)).status_code == 200
    assert (await client.get(f"{BASE}/kyc", headers=mine)).json()["note"] == "Blurry"

    assert (await client.post(f"{BASE}/kyc", json=FORM, headers=mine)).status_code == 201
    assert (await client.patch(url, json={"status": "approved"}, headers=boss)).status_code == 200
    # Past the KYC gate: this member simply has no earnings to withdraw.
    after = await client.post(f"{BASE}/affiliate/payouts", json=payout, headers=mine)
    assert after.status_code == 422, after.text


async def test_kyc_is_private_and_validated(client, db_session):
    first = await create_user(db_session, "kyc-first@example.com")
    second = await create_user(db_session, "kyc-second@example.com")
    await db_session.commit()
    mine = auth_headers(first)

    assert (await client.post(f"{BASE}/kyc", json=FORM)).status_code == 401
    assert (await client.get(f"{BASE}/admin/kyc", headers=mine)).status_code == 403
    for bad in (
        {"idNumber": "12345"},
        {"dateOfBirth": "2999-01-01"},
        {"selfie": "data:image/png;base64," + base64.b64encode(b"<script>").decode()},
        {"idFront": "https://example.com/card.png"},
    ):
        response = await client.post(f"{BASE}/kyc", json={**FORM, **bad}, headers=mine)
        assert response.status_code == 422, bad

    assert (await client.post(f"{BASE}/kyc", json=FORM, headers=mine)).status_code == 201
    # The same card cannot verify a second account.
    assert (await client.post(f"{BASE}/kyc", json=FORM, headers=auth_headers(second))).status_code == 409
