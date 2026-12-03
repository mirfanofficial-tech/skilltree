from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.core.errors import ForbiddenError, NotFoundError
from app.core.storage import storage
from app.db.session import get_db
from app.models.course import Course, Lesson, LessonProgress
from app.models.enrollment import Enrollment
from app.models.order import Order
from app.models.user import User
from app.schemas.common import Paginated, PaginationParams, from_orm_with, paginate
from app.schemas.orders import OrderOut
from app.schemas.student import LessonDetailOut, LessonProgressIn, LessonProgressOut, MyCourseOut

router = APIRouter(prefix="/student", tags=["student"])


@router.get("/me/courses", response_model=Paginated[MyCourseOut])
async def my_courses(
    params: PaginationParams = Depends(),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Enrollment)
        .where(Enrollment.user_id == current_user.id, Enrollment.is_active.is_(True))
        .options(selectinload(Enrollment.course).selectinload(Course.lessons))
    )
    total = int(
        await db.scalar(
            select(func.count(Enrollment.id)).where(
                Enrollment.user_id == current_user.id, Enrollment.is_active.is_(True)
            )
        )
        or 0
    )
    enrollments = (await db.scalars(stmt.limit(params.page_size).offset(params.offset))).all()

    completed_rows = (
        await db.execute(
            select(Lesson.course_id, func.count(LessonProgress.id))
            .join(Lesson, Lesson.id == LessonProgress.lesson_id)
            .where(LessonProgress.user_id == current_user.id, LessonProgress.completed.is_(True))
            .group_by(Lesson.course_id)
        )
    ).all()
    completed_by_course = {course_id: int(count) for course_id, count in completed_rows}

    items: list[MyCourseOut] = []
    for enrollment in enrollments:
        course = enrollment.course
        total_lessons = len(course.lessons)
        completed = completed_by_course.get(course.id, 0)
        percent = round(completed * 100 / total_lessons) if total_lessons else 0
        items.append(
            from_orm_with(
                MyCourseOut,
                course,
                order_id=enrollment.order_id,
                progress_percent=percent,
                completed_lessons=completed,
                total_lessons=total_lessons,
            )
        )
    return paginate(items, total, params)


@router.get("/me/courses/{course_id}/lessons", response_model=list[LessonDetailOut])
async def course_lessons(
    course_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    enrollment = await db.scalar(
        select(Enrollment).where(
            Enrollment.user_id == current_user.id,
            Enrollment.course_id == course_id,
            Enrollment.is_active.is_(True),
        )
    )
    if enrollment is None:
        raise ForbiddenError("You do not have access to this course.")

    lessons = (
        await db.scalars(select(Lesson).where(Lesson.course_id == course_id).order_by(Lesson.position))
    ).all()
    completed_ids = set(
        (
            await db.scalars(
                select(LessonProgress.lesson_id).where(
                    LessonProgress.user_id == current_user.id,
                    LessonProgress.completed.is_(True),
                )
            )
        ).all()
    )
    return [
        from_orm_with(
            LessonDetailOut,
            lesson,
            video_url=storage.signed_url(lesson.video_url) if lesson.video_url else None,
            completed=lesson.id in completed_ids,
        )
        for lesson in lessons
    ]


@router.post("/lessons/{lesson_id}/progress", response_model=LessonProgressOut)
async def update_progress(
    lesson_id: UUID,
    data: LessonProgressIn,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    lesson = await db.get(Lesson, lesson_id)
    if lesson is None:
        raise NotFoundError("Lesson not found.")
    enrollment = await db.scalar(
        select(Enrollment).where(
            Enrollment.user_id == current_user.id,
            Enrollment.course_id == lesson.course_id,
            Enrollment.is_active.is_(True),
        )
    )
    if enrollment is None:
        raise ForbiddenError("You do not have access to this lesson.")

    progress = await db.scalar(
        select(LessonProgress).where(
            LessonProgress.user_id == current_user.id,
            LessonProgress.lesson_id == lesson_id,
        )
    )
    completed_at = datetime.now(UTC) if data.completed else None
    if progress is None:
        progress = LessonProgress(
            user_id=current_user.id,
            lesson_id=lesson_id,
            completed=data.completed,
            completed_at=completed_at,
        )
        db.add(progress)
    else:
        progress.completed = data.completed
        progress.completed_at = completed_at
    await db.commit()
    await db.refresh(progress)
    return LessonProgressOut(lesson_id=lesson_id, completed=progress.completed, completed_at=progress.completed_at)


@router.get("/me/orders", response_model=Paginated[OrderOut])
async def my_orders(
    params: PaginationParams = Depends(),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    total = int(await db.scalar(select(func.count(Order.id)).where(Order.user_id == current_user.id)) or 0)
    orders = (
        await db.scalars(
            select(Order)
            .where(Order.user_id == current_user.id)
            .order_by(Order.created_at.desc())
            .limit(params.page_size)
            .offset(params.offset)
        )
    ).all()
    return paginate([OrderOut.model_validate(order) for order in orders], total, params)
