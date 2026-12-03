from app.models.user import UserRole
from app.tests.conftest import create_user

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
    response = await client.get(f"{BASE}/affiliate/leaderboard", headers=headers)
    assert response.status_code == 200
    assert response.json() == []
