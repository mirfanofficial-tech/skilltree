from app.core.config import settings
from app.models.user import UserRole
from app.services import captcha_service
from app.tests.conftest import auth_headers, create_user

COMPAT = "/api/v1/compat"


async def test_captcha_guards_login_and_signup_once_enabled(client, db_session, monkeypatch):
    boss = await create_user(db_session, "captcha-boss@example.com", UserRole.ADMIN)
    staff = await create_user(db_session, "captcha-staff@example.com", UserRole.ADMIN)
    staff.is_super_admin = False
    await db_session.commit()
    seen: list[tuple[str, str]] = []

    def fake_google(secret: str, token: str) -> dict:
        seen.append((secret, token))
        return {"success": token == "good"}

    monkeypatch.setattr(captcha_service, "_ask_google", fake_google)
    url = f"{COMPAT}/admin/captcha"
    keys = {"enabled": True, "siteKey": "site-key", "secretKey": "secret-key"}

    assert (await client.get(url, headers=auth_headers(staff))).status_code == 403
    assert (await client.put(url, json=keys, headers=auth_headers(staff))).status_code == 403
    # Keys that do not pass a real check cannot be switched on.
    for token in ("", "bad"):
        refused = await client.put(url, json={**keys, "captchaToken": token}, headers=auth_headers(boss))
        assert refused.status_code == 422
    assert (await client.get(f"{COMPAT}/settings/public")).json()["captchaSiteKey"] is None

    saved = await client.put(url, json={**keys, "captchaToken": "good"}, headers=auth_headers(boss))
    assert saved.status_code == 200, saved.text
    assert saved.json()["hasSecret"] is True and "secretKey" not in saved.json()
    assert (await client.get(f"{COMPAT}/settings/public")).json()["captchaSiteKey"] == "site-key"
    assert "secret-key" not in str(await captcha_service.config(db_session))

    login = {"email": "captcha-boss@example.com", "password": "password123"}
    signup = {"name": "New Person", "email": "captcha-new@example.com", "password": "password123"}
    for path, body in (("/auth/login", login), ("/auth/register", signup)):
        for base in (COMPAT, "/api/v1"):
            data = {**body, "full_name": "New Person"}
            assert (await client.post(base + path, json=data)).status_code == 422, base + path
            assert (await client.post(base + path, json={**data, "captchaToken": "bad"})).status_code == 422
    ok = await client.post(f"{COMPAT}/auth/login", json={**login, "captchaToken": "good"})
    assert ok.status_code == 200, ok.text
    made = await client.post(f"{COMPAT}/auth/register", json={**signup, "captchaToken": "good"})
    assert made.status_code == 201, made.text
    assert seen[-1] == ("secret-key", "good")

    # The server switch is the way back in.
    monkeypatch.setattr(settings, "CAPTCHA_DISABLED", True)
    assert (await client.post(f"{COMPAT}/auth/login", json=login)).status_code == 200


async def test_settings_managers_cannot_overwrite_captcha(client, db_session):
    boss = await create_user(db_session, "captcha-native@example.com", UserRole.ADMIN)
    await db_session.commit()
    response = await client.put("/api/v1/admin/settings/captcha", json={"enabled": True}, headers=auth_headers(boss))
    assert response.status_code == 403
