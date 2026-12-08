from uuid import UUID

from sqlalchemy import select

from app.models.course import Lesson, LessonProgress
from app.models.user import UserRole
from app.tests.conftest import auth_headers, create_user

URL = "/api/v1/compat/admin/courses"


async def test_saving_lessons_keeps_their_identity_and_progress(client, db_session):
    admin = await create_user(db_session, "lesson-admin@example.com", UserRole.ADMIN)
    student = await create_user(db_session, "lesson-student@example.com")
    await db_session.commit()
    headers = auth_headers(admin)
    first = {"title": "One", "description": "First steps", "videoUrl": "videos/one.mp4", "durationSeconds": 95}

    made = await client.post(
        URL, headers=headers, json={"title": "Course", "slug": "lesson-course", "description": "d", "lessons": [first]}
    )
    assert made.status_code == 201, made.text
    course = made.json()
    lesson = course["lessons"][0]
    assert lesson["description"] == "First steps"
    db_session.add(LessonProgress(user_id=student.id, lesson_id=UUID(lesson["id"]), completed=True))
    await db_session.commit()

    # Edit one lesson and add another, sending only the lesson list.
    updated = await client.put(
        f"{URL}/{course['id']}",
        headers=headers,
        json={"lessons": [{**lesson, "title": "One edited"}, {"title": "Two"}]},
    )
    assert updated.status_code == 200, updated.text
    after = updated.json()
    assert [item["title"] for item in after["lessons"]] == ["One edited", "Two"]
    assert after["lessons"][0]["id"] == lesson["id"]
    assert after["title"] == "Course"
    assert await db_session.scalar(select(LessonProgress)) is not None
    # The temporary playback link sent to the editor is not stored over the real file.
    stored = await db_session.get(Lesson, UUID(lesson["id"]))
    await db_session.refresh(stored)
    assert stored.video_url == "videos/one.mp4"

    blank = await client.put(f"{URL}/{course['id']}", headers=headers, json={"lessons": [{"title": "  "}]})
    assert blank.status_code == 422
