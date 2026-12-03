from datetime import UTC, datetime
from typing import Any, cast
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.engine import CursorResult
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enrollment import Enrollment
from app.models.order import Order
from app.models.package import PackageCourse


def _now() -> datetime:
    return datetime.now(UTC)


async def grant_enrollments(db: AsyncSession, order: Order) -> int:
    """Grant every course in the package; reactivate a revoked enrollment if needed."""
    course_ids: list[UUID] = list(
        (
            await db.scalars(
                select(PackageCourse.course_id).where(PackageCourse.package_id == order.package_id)
            )
        ).all()
    )
    if not course_ids:
        return 0

    existing = {
        row.course_id: row
        for row in (
            await db.scalars(
                select(Enrollment).where(
                    Enrollment.user_id == order.user_id,
                    Enrollment.course_id.in_(course_ids),
                )
            )
        ).all()
    }

    now = _now()
    for course_id in course_ids:
        enrollment = existing.get(course_id)
        if enrollment is None:
            db.add(
                Enrollment(
                    user_id=order.user_id,
                    course_id=course_id,
                    order_id=order.id,
                    granted_at=now,
                    is_active=True,
                )
            )
        elif not enrollment.is_active or enrollment.order_id != order.id:
            enrollment.is_active = True
            enrollment.order_id = order.id
            enrollment.granted_at = now
            enrollment.revoked_at = None

    await db.flush()
    return len(course_ids)


async def revoke_enrollments(db: AsyncSession, order: Order) -> int:
    result = await db.execute(
        update(Enrollment)
        .where(Enrollment.order_id == order.id, Enrollment.is_active.is_(True))
        .values(is_active=False, revoked_at=_now())
    )
    await db.flush()
    return int(cast(CursorResult[Any], result).rowcount or 0)
