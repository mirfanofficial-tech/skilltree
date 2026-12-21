from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.models.course import Course, Lesson
from app.models.package import Package, PackageCourse
from app.schemas.catalog import (
    CourseCreateIn,
    CourseUpdateIn,
    LessonCreateIn,
    LessonUpdateIn,
    PackageCreateIn,
    PackageUpdateIn,
)


def _package_query():
    return select(Package).options(
        selectinload(Package.course_links)
        .selectinload(PackageCourse.course)
        .selectinload(Course.lessons)
    )


async def list_packages(
    db: AsyncSession,
    *,
    search: str | None = None,
    active_only: bool = True,
    limit: int = 20,
    offset: int = 0,
) -> tuple[list[Package], int]:
    stmt = _package_query()
    count_stmt = select(func.count(Package.id))
    if active_only:
        stmt = stmt.where(Package.is_active.is_(True))
        count_stmt = count_stmt.where(Package.is_active.is_(True))
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(Package.name.ilike(pattern) | Package.slug.ilike(pattern))
        count_stmt = count_stmt.where(Package.name.ilike(pattern) | Package.slug.ilike(pattern))
    total = int(await db.scalar(count_stmt) or 0)
    rows = (await db.scalars(stmt.order_by(Package.sort_order.asc(), Package.name.asc()).limit(limit).offset(offset))).all()
    return list(rows), total


async def get_package(db: AsyncSession, slug: str, *, active_only: bool = True) -> Package:
    stmt = _package_query().where(Package.slug == slug)
    if active_only:
        stmt = stmt.where(Package.is_active.is_(True))
    package = await db.scalar(stmt)
    if package is None:
        raise NotFoundError("Package not found.")
    return package


async def list_courses(
    db: AsyncSession,
    *,
    published_only: bool = True,
    limit: int = 20,
    offset: int = 0,
) -> tuple[list[Course], int]:
    stmt = select(Course)
    count_stmt = select(func.count(Course.id))
    if published_only:
        stmt = stmt.where(Course.is_published.is_(True))
        count_stmt = count_stmt.where(Course.is_published.is_(True))
    total = int(await db.scalar(count_stmt) or 0)
    rows = (await db.scalars(stmt.order_by(Course.title.asc()).limit(limit).offset(offset))).all()
    return list(rows), total


async def get_course(db: AsyncSession, slug: str, *, published_only: bool = True) -> Course:
    stmt = select(Course).options(selectinload(Course.lessons)).where(Course.slug == slug)
    if published_only:
        stmt = stmt.where(Course.is_published.is_(True))
    course = await db.scalar(stmt)
    if course is None:
        raise NotFoundError("Course not found.")
    return course


async def _ensure_slug_available(db: AsyncSession, slug: str, entity_id: UUID | None = None) -> None:
    row = await db.scalar(select(Package.id).where(Package.slug == slug))
    if row is not None and row != entity_id:
        raise ConflictError("A package with this slug already exists.")


async def _ensure_course_slug_available(db: AsyncSession, slug: str, entity_id: UUID | None = None) -> None:
    row = await db.scalar(select(Course.id).where(Course.slug == slug))
    if row is not None and row != entity_id:
        raise ConflictError("A course with this slug already exists.")


async def _set_package_courses(db: AsyncSession, package: Package, course_ids: list[UUID]) -> None:
    if course_ids:
        found = set((await db.scalars(select(Course.id).where(Course.id.in_(course_ids)))).all())
        missing = set(course_ids) - found
        if missing:
            raise ValidationError("One or more courses do not exist.", details={"course_ids": [str(x) for x in missing]})
    existing = (await db.scalars(select(PackageCourse).where(PackageCourse.package_id == package.id))).all()
    for link in existing:
        await db.delete(link)
    await db.flush()
    for course_id in dict.fromkeys(course_ids):
        db.add(PackageCourse(package_id=package.id, course_id=course_id))
    await db.flush()


async def create_package(db: AsyncSession, data: PackageCreateIn) -> Package:
    await _ensure_slug_available(db, data.slug)
    package = Package(
        name=data.name,
        slug=data.slug,
        description=data.description,
        price=data.price,
        currency=data.currency.upper(),
        commission_rate=data.commission_rate,
        network_marketing=data.network_marketing,
        team_commission_rate=data.team_commission_rate,
        thumbnail_url=data.thumbnail_url,
        is_active=data.is_active,
        featured=data.featured,
        sort_order=data.sort_order,
    )
    db.add(package)
    await db.flush()
    await _set_package_courses(db, package, data.course_ids)
    await db.commit()
    await db.refresh(package)
    return package


async def update_package(db: AsyncSession, package: Package, data: PackageUpdateIn) -> Package:
    payload = data.model_dump(exclude_unset=True, exclude={"course_ids"})
    if "slug" in payload:
        await _ensure_slug_available(db, payload["slug"], package.id)
    if "currency" in payload and payload["currency"]:
        payload["currency"] = payload["currency"].upper()
    for key, value in payload.items():
        setattr(package, key, value)
    if data.course_ids is not None:
        await _set_package_courses(db, package, data.course_ids)
    await db.commit()
    await db.refresh(package)
    return package


async def delete_package(db: AsyncSession, package: Package) -> None:
    await db.delete(package)
    await db.commit()


async def create_course(db: AsyncSession, data: CourseCreateIn) -> Course:
    await _ensure_course_slug_available(db, data.slug)
    course = Course(**data.model_dump())
    db.add(course)
    await db.commit()
    await db.refresh(course)
    return course


async def update_course(db: AsyncSession, course: Course, data: CourseUpdateIn) -> Course:
    payload = data.model_dump(exclude_unset=True)
    if "slug" in payload and payload["slug"]:
        await _ensure_course_slug_available(db, payload["slug"], course.id)
    for key, value in payload.items():
        setattr(course, key, value)
    await db.commit()
    await db.refresh(course)
    return course


async def delete_course(db: AsyncSession, course: Course) -> None:
    await db.delete(course)
    await db.commit()


async def create_lesson(db: AsyncSession, course: Course, data: LessonCreateIn) -> Lesson:
    lesson = Lesson(course_id=course.id, **data.model_dump())
    db.add(lesson)
    await db.commit()
    await db.refresh(lesson)
    return lesson


async def update_lesson(db: AsyncSession, lesson: Lesson, data: LessonUpdateIn) -> Lesson:
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(lesson, key, value)
    await db.commit()
    await db.refresh(lesson)
    return lesson


async def delete_lesson(db: AsyncSession, lesson: Lesson) -> None:
    await db.delete(lesson)
    await db.commit()
