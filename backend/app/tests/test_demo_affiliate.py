import importlib.util
from pathlib import Path

from sqlalchemy import select

from app.models.user import User
from app.tests.conftest import auth_headers, create_course, create_package

BASE = "/api/v1/compat"


def load_script():
    path = Path(__file__).resolve().parents[2] / "scripts" / "demo_affiliate.py"
    spec = importlib.util.spec_from_file_location("demo_affiliate", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


async def test_demo_affiliate_shows_the_requested_earnings_and_can_be_removed(client, db_session, monkeypatch):
    monkeypatch.setenv("DEMO_PASSWORD", "Test-only-pass-123")
    script = load_script()
    package = await create_package(db_session, [await create_course(db_session)], slug="ult")
    package.name = script.PACKAGE_NAME
    await db_session.commit()

    await script.create(db_session)
    login = await client.post(f"{BASE}/auth/login", json={"email": script.EMAIL, "password": "Test-only-pass-123"})
    assert login.status_code == 200
    user = await db_session.scalar(select(User).where(User.email == script.EMAIL))
    headers = auth_headers(user)
    data = (await client.get(f"{BASE}/affiliate/dashboard", headers=headers)).json()
    assert data["packageName"] == script.PACKAGE_NAME and data["hasPackage"] is True
    assert data["periods"] == {"today": 15000, "last7Days": 100000, "last30Days": 250000, "total": 500000}
    assert (await client.get(f"{BASE}/affiliate/commissions", params={"kind": "package"}, headers=headers)).json()["earnings"]["total"] == 500000

    removed = await script.remove(db_session)
    assert removed["users"] == 2 and removed["affiliates"] == 1 and removed["orders"] == 22
    gone = await client.post(f"{BASE}/auth/login", json={"email": script.EMAIL, "password": "Test-only-pass-123"})
    assert gone.status_code == 401
