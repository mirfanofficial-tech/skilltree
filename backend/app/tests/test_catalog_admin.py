from app.models.user import UserRole
from app.tests.conftest import auth_headers, create_user


async def test_admin_creates_course_and_package_with_audit(client, db_session) -> None:
    admin = await create_user(db_session, "catalog-admin@example.com", UserRole.ADMIN)
    headers = auth_headers(admin)

    course = await client.post(
        "/api/v1/admin/courses",
        headers=headers,
        json={
            "title": "YouTube Growth",
            "slug": "youtube-growth",
            "description": "Grow a channel.",
            "is_published": True,
        },
    )
    assert course.status_code == 201, course.text
    course_id = course.json()["id"]

    package = await client.post(
        "/api/v1/admin/packages",
        headers=headers,
        json={
            "name": "Growth Bundle",
            "slug": "growth-bundle",
            "description": "A dynamic bundle.",
            "price": "199.00",
            "currency": "PKR",
            "commission_rate": "17.50",
            "is_active": True,
            "sort_order": 2,
            "course_ids": [course_id],
        },
    )
    assert package.status_code == 201, package.text
    body = package.json()
    assert body["commission_rate"] == "17.50"
    assert body["course_count"] == 1
    assert body["courses"][0]["slug"] == "youtube-growth"

    public = await client.get("/api/v1/public/packages/growth-bundle")
    assert public.status_code == 200, public.text
    assert public.json()["commission_rate"] == "17.50"
    assert len(public.json()["courses"]) == 1

    audit = await client.get("/api/v1/admin/audit-logs?entity=package&action=create", headers=headers)
    assert audit.status_code == 200, audit.text
    assert audit.json()["pagination"]["total"] == 1
    assert audit.json()["items"][0]["action"] == "create"


async def test_non_admin_cannot_use_admin_catalog(client, db_session) -> None:
    student = await create_user(db_session, "catalog-student@example.com")
    response = await client.post(
        "/api/v1/admin/courses",
        headers=auth_headers(student),
        json={"title": "Not Allowed", "slug": "not-allowed"},
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"


async def test_package_update_deactivate_and_reorder(client, db_session) -> None:
    from decimal import Decimal

    from app.tests.conftest import create_course, create_package

    admin = await create_user(db_session, "catalog-admin-2@example.com", UserRole.ADMIN)
    headers = auth_headers(admin)
    course = await create_course(db_session, "update-course")
    package = await create_package(db_session, [course], slug="update-bundle")

    updated = await client.put(
        f"/api/v1/admin/packages/{package.id}",
        headers=headers,
        json={
            "commission_rate": "25.50",
            "course_ids": [str(course.id)],
        },
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["commission_rate"] == "25.50"

    reordered = await client.patch(
        f"/api/v1/admin/packages/{package.id}?sort_order=7", headers=headers
    )
    assert reordered.status_code == 200, reordered.text
    assert reordered.json()["sort_order"] == 7

    deactivated = await client.put(
        f"/api/v1/admin/packages/{package.id}", headers=headers, json={"is_active": False}
    )
    assert deactivated.status_code == 200, deactivated.text

    hidden = await client.get("/api/v1/public/packages/update-bundle")
    assert hidden.status_code == 404

    audit = await client.get("/api/v1/admin/audit-logs?entity=package", headers=headers)
    assert audit.status_code == 200, audit.text
    assert audit.json()["pagination"]["total"] == 3

    await db_session.refresh(package)
    assert package.commission_rate == Decimal("25.50")


async def test_admin_lesson_crud_records_audit(client, db_session) -> None:
    from app.tests.conftest import create_course

    admin = await create_user(db_session, "lesson-admin@example.com", UserRole.ADMIN)
    headers = auth_headers(admin)
    course = await create_course(db_session, "lesson-course")

    created = await client.post(
        f"/api/v1/admin/courses/{course.id}/lessons",
        headers=headers,
        json={"title": "Lesson Two", "position": 2, "duration_sec": 120, "is_preview": False},
    )
    assert created.status_code == 201, created.text
    lesson_id = created.json()["id"]

    updated = await client.put(
        f"/api/v1/admin/lessons/{lesson_id}", headers=headers, json={"title": "Lesson Two Updated"}
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["title"] == "Lesson Two Updated"

    deleted = await client.delete(f"/api/v1/admin/lessons/{lesson_id}", headers=headers)
    assert deleted.status_code == 204

    audit = await client.get("/api/v1/admin/audit-logs?entity=lesson", headers=headers)
    assert audit.status_code == 200, audit.text
    assert audit.json()["pagination"]["total"] == 3
