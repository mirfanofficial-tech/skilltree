from app.core.permissions import required_for
from app.models.user import UserRole
from app.tests.conftest import auth_headers, create_user

BASE = "/api/v1/compat/admin"


async def test_staff_get_only_what_their_role_allows(client, db_session):
    boss = await create_user(db_session, "roles-boss@example.com", UserRole.ADMIN)
    await db_session.commit()
    top = auth_headers(boss)

    role = await client.post(
        f"{BASE}/roles", headers=top, json={"name": "Order desk", "permissions": ["orders.manage", "nope.x"]}
    )
    assert role.status_code == 201, role.text
    assert role.json()["permissions"] == ["orders.view", "orders.manage"]

    added = await client.post(
        f"{BASE}/staff",
        headers=top,
        json={"email": "Desk@Example.com", "name": "Desk", "password": "password123", "roleId": role.json()["id"]},
    )
    assert added.status_code == 201, added.text
    login = await client.post(
        "/api/v1/compat/auth/login", json={"email": "desk@example.com", "password": "password123"}
    )
    assert login.json()["user"]["permissions"] == ["orders.view", "orders.manage"]
    assert login.json()["user"]["isSuperAdmin"] is False
    desk = {"Authorization": f"Bearer {login.json()['tokens']['accessToken']}"}

    assert (await client.get(f"{BASE}/orders", headers=desk)).status_code == 200
    assert (await client.get(f"{BASE}/users", headers=desk)).status_code == 200  # buyer names on orders
    for method, path in (
        ("GET", "/settings"),
        ("PUT", "/settings"),
        ("GET", "/kyc"),
        ("GET", "/payouts"),
        ("GET", "/dashboard"),
        ("GET", "/roles"),
        ("GET", "/staff"),
        ("POST", "/staff"),
        ("POST", "/commissions/approve-due"),
        ("GET", "/reviews"),
    ):
        response = await client.request(method, BASE + path, headers=desk, json={})
        assert response.status_code == 403, f"{method} {path} {response.status_code}"
    # The older native admin API is guarded by the same rules.
    assert (await client.get("/api/v1/admin/payouts", headers=desk)).status_code == 403
    assert (await client.get("/api/v1/admin/orders", headers=desk)).status_code == 200

    # Changing the role takes effect at once, and view does not allow changes.
    await client.put(
        f"{BASE}/roles/{role.json()['id']}", headers=top, json={"name": "Order desk", "permissions": ["orders.view"]}
    )
    blocked = await client.post(f"{BASE}/orders/00000000-0000-0000-0000-000000000000/approve", headers=desk, json={})
    assert blocked.status_code == 403

    assert (await client.delete(f"{BASE}/roles/{role.json()['id']}", headers=top)).status_code == 409
    assert (await client.delete(f"{BASE}/staff/{boss.id}", headers=top)).status_code == 409
    assert (await client.delete(f"{BASE}/staff/{added.json()['id']}", headers=top)).status_code == 200
    assert (await client.get(f"{BASE}/orders", headers=desk)).status_code == 403
    assert (await client.delete(f"{BASE}/roles/{role.json()['id']}", headers=top)).status_code == 200


def test_unmapped_admin_paths_are_super_admin_only():
    assert required_for("GET", "/api/v1/compat/admin/something-new") == set()
    assert required_for("POST", "/api/v1/compat/admin/demo/reset") == set()
    assert required_for("POST", "/api/v1/compat/admin/audit-logs") == set()
    assert required_for("DELETE", "/api/v1/compat/admin/faqs/1") == {"content.manage"}
