from app.core.config import settings
from app.core.rate_limit import rate_limiter
from app.tests.conftest import create_user


async def test_register_login_refresh_me_and_change_password(client) -> None:
    email = "new-student@example.com"
    await rate_limiter.clear_login_state(email)

    registered = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "New Student",
            "email": email,
            "password": "password123",
            "phone": "+123456789",
        },
    )
    assert registered.status_code == 201, registered.text
    tokens = registered.json()
    assert tokens["user"]["email"] == email
    assert tokens["user"]["role"] == "student"

    login = await client.post("/api/v1/auth/login", json={"email": email, "password": "password123"})
    assert login.status_code == 200, login.text
    access = login.json()["access_token"]
    refresh = login.json()["refresh_token"]

    refreshed = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh})
    assert refreshed.status_code == 200, refreshed.text
    assert refreshed.json()["user"]["id"] == tokens["user"]["id"]

    me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {access}"})
    assert me.status_code == 200, me.text
    assert me.json()["email"] == email

    changed = await client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "password123", "new_password": "newpassword123"},
        headers={"Authorization": f"Bearer {access}"},
    )
    assert changed.status_code == 200, changed.text

    old_login = await client.post("/api/v1/auth/login", json={"email": email, "password": "password123"})
    assert old_login.status_code == 401
    assert old_login.json()["error"]["code"] == "unauthorized"

    new_login = await client.post("/api/v1/auth/login", json={"email": email, "password": "newpassword123"})
    assert new_login.status_code == 200, new_login.text


async def test_duplicate_registration_returns_conflict(client) -> None:
    payload = {"full_name": "Dup User", "email": "dup@example.com", "password": "password123"}
    first = await client.post("/api/v1/auth/register", json=payload)
    assert first.status_code == 201, first.text

    second = await client.post("/api/v1/auth/register", json=payload)
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "conflict"


async def test_refresh_token_cannot_be_used_as_access_token(client) -> None:
    registered = await client.post(
        "/api/v1/auth/register",
        json={"full_name": "Token User", "email": "token@example.com", "password": "password123"},
    )
    assert registered.status_code == 201, registered.text
    refresh_token = registered.json()["refresh_token"]

    response = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {refresh_token}"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"


async def test_repeated_login_failures_lock_account(client, db_session, monkeypatch) -> None:
    monkeypatch.setattr(settings, "LOGIN_RATE_LIMIT", 3)
    email = "lock-me@example.com"
    await create_user(db_session, email)
    await rate_limiter.clear_login_state(email)

    for _ in range(3):
        response = await client.post(
            "/api/v1/auth/login", json={"email": email, "password": "wrongpassword"}
        )
        assert response.status_code == 401, response.text

    locked = await client.post("/api/v1/auth/login", json={"email": email, "password": "password123"})
    assert locked.status_code == 429
    assert locked.json()["error"]["code"] == "rate_limited"

    await rate_limiter.clear_login_state(email)
