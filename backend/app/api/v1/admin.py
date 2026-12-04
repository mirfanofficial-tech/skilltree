from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, require_admin
from app.core.errors import ConflictError, ForbiddenError, NotFoundError
from app.db.session import get_db
from app.models.affiliate import Affiliate, AffiliateStatus
from app.models.audit import AuditLog
from app.models.course import Course, Lesson
from app.models.order import Order, OrderStatus
from app.models.package import Package, PackageCourse
from app.models.payout import PayoutRequest, PayoutStatus
from app.models.user import User, UserRole
from app.schemas.admin import (
    AdminAffiliateOut,
    AdminOrderOut,
    AuditLogOut,
    ReportOut,
    SettingOut,
)
from app.schemas.affiliate import AffiliateOut, ReferralOut
from app.schemas.auth import UserOut
from app.schemas.catalog import (
    CourseCreateIn,
    CourseOut,
    CourseUpdateIn,
    LessonCreateIn,
    LessonOut,
    LessonUpdateIn,
    PackageCreateIn,
    PackageDetailOut,
    PackageOut,
    PackageUpdateIn,
)
from app.schemas.common import PaginationParams, from_orm_with, paginate
from app.schemas.orders import PaymentOut
from app.services import (
    audit_service,
    catalog_service,
    commission_service,
    order_service,
    payout_service,
    setting_service,
)

router = APIRouter(
    prefix="/admin",
    tags=["admin"],
    dependencies=[Depends(require_admin)],
)


async def _audit(
    db: AsyncSession,
    admin: User,
    action: str,
    entity: str,
    entity_id: str | UUID | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    await audit_service.record(db, admin.id, action, entity, entity_id, details)


async def _package_detail(db: AsyncSession, package_id: UUID) -> PackageDetailOut:
    package = await db.scalar(
        select(Package)
        .options(selectinload(Package.course_links).selectinload(PackageCourse.course))
        .where(Package.id == package_id)
    )
    if package is None:
        raise NotFoundError("Package not found.")
    courses = [CourseOut.model_validate(link.course) for link in package.course_links]
    return from_orm_with(
        PackageDetailOut,
        package,
        course_count=len(courses),
        courses=courses,
    )


def _order_out(order: Order) -> AdminOrderOut:
    return from_orm_with(
        AdminOrderOut,
        order,
        user_email=order.user.email,
        package_name=order.package.name,
        payments=[PaymentOut.model_validate(payment) for payment in order.payments],
    )


def _order_query():
    return select(Order).options(
        selectinload(Order.user),
        selectinload(Order.package),
        selectinload(Order.payments),
    )


# ---------------- Packages ----------------


@router.get("/packages", response_model=dict)
async def list_packages(
    params: PaginationParams = Depends(),
    search: str | None = Query(default=None, max_length=100),
    db: AsyncSession = Depends(get_db),
):
    packages, total = await catalog_service.list_packages(
        db, search=search, active_only=False, limit=params.page_size, offset=params.offset
    )
    items = [
        from_orm_with(PackageOut, p, course_count=len(p.course_links))
        for p in packages
    ]
    return paginate(items, total, params)


@router.post("/packages", response_model=PackageDetailOut, status_code=status.HTTP_201_CREATED)
async def create_package(
    data: PackageCreateIn,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    package = await catalog_service.create_package(db, data)
    await _audit(db, admin, "create", "package", package.id, {"slug": package.slug})
    await db.commit()
    return await _package_detail(db, package.id)


@router.get("/packages/{package_id}", response_model=PackageDetailOut)
async def get_package(package_id: UUID, db: AsyncSession = Depends(get_db)):
    return await _package_detail(db, package_id)


@router.put("/packages/{package_id}", response_model=PackageDetailOut)
async def update_package(
    package_id: UUID,
    data: PackageUpdateIn,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    package = await db.get(Package, package_id)
    if package is None:
        raise NotFoundError("Package not found.")
    updated = await catalog_service.update_package(db, package, data)
    await _audit(db, admin, "update", "package", package_id, data.model_dump(exclude_unset=True))
    await db.commit()
    return await _package_detail(db, updated.id)


@router.delete("/packages/{package_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_package(
    package_id: UUID,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    package = await db.get(Package, package_id)
    if package is None:
        raise NotFoundError("Package not found.")
    await catalog_service.delete_package(db, package)
    await _audit(db, admin, "delete", "package", package_id, {"slug": package.slug})
    await db.commit()


@router.patch("/packages/{package_id}", response_model=PackageDetailOut)
@router.patch("/packages/{package_id}/reorder", response_model=PackageDetailOut)
async def reorder_package(
    package_id: UUID,
    sort_order: int = Query(ge=0),
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    package = await db.get(Package, package_id)
    if package is None:
        raise NotFoundError("Package not found.")
    package.sort_order = sort_order
    await db.flush()
    await _audit(db, admin, "reorder", "package", package_id, {"sort_order": sort_order})
    await db.commit()
    return await _package_detail(db, package.id)


# ---------------- Courses and lessons ----------------


@router.get("/courses", response_model=dict)
async def list_courses(
    params: PaginationParams = Depends(),
    db: AsyncSession = Depends(get_db),
):
    courses, total = await catalog_service.list_courses(
        db, published_only=False, limit=params.page_size, offset=params.offset
    )
    return paginate([CourseOut.model_validate(c) for c in courses], total, params)


@router.post("/courses", response_model=CourseOut, status_code=status.HTTP_201_CREATED)
async def create_course(
    data: CourseCreateIn,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    course = await catalog_service.create_course(db, data)
    await _audit(db, admin, "create", "course", course.id, {"slug": course.slug})
    await db.commit()
    return course


@router.put("/courses/{course_id}", response_model=CourseOut)
async def update_course(
    course_id: UUID,
    data: CourseUpdateIn,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    course = await db.get(Course, course_id)
    if course is None:
        raise NotFoundError("Course not found.")
    updated = await catalog_service.update_course(db, course, data)
    await _audit(db, admin, "update", "course", course_id, data.model_dump(exclude_unset=True))
    await db.commit()
    return updated


@router.delete("/courses/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_course(
    course_id: UUID,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    course = await db.get(Course, course_id)
    if course is None:
        raise NotFoundError("Course not found.")
    await catalog_service.delete_course(db, course)
    await _audit(db, admin, "delete", "course", course_id, {"slug": course.slug})
    await db.commit()


@router.get("/courses/{course_id}/lessons", response_model=list[LessonOut])
async def list_lessons(course_id: UUID, db: AsyncSession = Depends(get_db)):
    course = await db.scalar(
        select(Course).options(selectinload(Course.lessons)).where(Course.id == course_id)
    )
    if course is None:
        raise NotFoundError("Course not found.")
    return [LessonOut.model_validate(lesson) for lesson in course.lessons]


@router.post("/courses/{course_id}/lessons", response_model=LessonOut, status_code=status.HTTP_201_CREATED)
async def create_lesson(
    course_id: UUID,
    data: LessonCreateIn,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    course = await db.get(Course, course_id)
    if course is None:
        raise NotFoundError("Course not found.")
    lesson = await catalog_service.create_lesson(db, course, data)
    await _audit(db, admin, "create", "lesson", lesson.id, {"course_id": str(course_id)})
    await db.commit()
    return lesson


@router.put("/lessons/{lesson_id}", response_model=LessonOut)
async def update_lesson(
    lesson_id: UUID,
    data: LessonUpdateIn,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    lesson = await db.get(Lesson, lesson_id)
    if lesson is None:
        raise NotFoundError("Lesson not found.")
    updated = await catalog_service.update_lesson(db, lesson, data)
    await _audit(db, admin, "update", "lesson", lesson_id, data.model_dump(exclude_unset=True))
    await db.commit()
    return updated


@router.delete("/lessons/{lesson_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_lesson(
    lesson_id: UUID,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    lesson = await db.get(Lesson, lesson_id)
    if lesson is None:
        raise NotFoundError("Lesson not found.")
    await catalog_service.delete_lesson(db, lesson)
    await _audit(db, admin, "delete", "lesson", lesson_id, {"course_id": str(lesson.course_id)})
    await db.commit()


# ---------------- Users ----------------


@router.get("/users", response_model=dict)
async def list_users(
    params: PaginationParams = Depends(),
    search: str | None = Query(default=None, max_length=100),
    role: str | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(User)
    count_stmt = select(func.count(User.id))
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(User.email.ilike(pattern) | User.full_name.ilike(pattern))
        count_stmt = count_stmt.where(User.email.ilike(pattern) | User.full_name.ilike(pattern))
    if role:
        stmt = stmt.where(User.role == role)
        count_stmt = count_stmt.where(User.role == role)
    if is_active is not None:
        stmt = stmt.where(User.is_active.is_(is_active))
        count_stmt = count_stmt.where(User.is_active.is_(is_active))
    total = int(await db.scalar(count_stmt) or 0)
    rows = (
        await db.scalars(stmt.order_by(User.created_at.desc()).limit(params.page_size).offset(params.offset))
    ).all()
    return paginate([UserOut.model_validate(row) for row in rows], total, params)


@router.get("/users/{user_id}", response_model=UserOut)
async def get_user(user_id: UUID, db: AsyncSession = Depends(get_db)):
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found.")
    return user


@router.patch("/users/{user_id}/status", response_model=UserOut)
async def set_user_status(
    user_id: UUID,
    is_active: bool,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found.")
    if user.role == UserRole.ADMIN and not is_active:
        raise ConflictError("Admin accounts cannot be suspended here.")
    user.is_active = is_active
    await db.flush()
    await _audit(db, admin, "set_status", "user", user_id, {"is_active": is_active})
    await db.commit()
    await db.refresh(user)
    return user


# ---------------- Orders ----------------


@router.get("/orders", response_model=dict)
async def list_orders(
    params: PaginationParams = Depends(),
    order_status: str | None = Query(default=None, alias="status"),
    db: AsyncSession = Depends(get_db),
):
    stmt = _order_query()
    count_stmt = select(func.count(Order.id))
    if order_status:
        stmt = stmt.where(Order.status == order_status)
        count_stmt = count_stmt.where(Order.status == order_status)
    total = int(await db.scalar(count_stmt) or 0)
    orders = (
        await db.scalars(stmt.order_by(Order.created_at.desc()).limit(params.page_size).offset(params.offset))
    ).all()
    return paginate([_order_out(order) for order in orders], total, params)


@router.get("/orders/{order_id}", response_model=AdminOrderOut)
async def get_order(order_id: UUID, db: AsyncSession = Depends(get_db)):
    order = await db.scalar(_order_query().where(Order.id == order_id))
    if order is None:
        raise NotFoundError("Order not found.")
    return _order_out(order)


@router.post("/orders/{order_id}/approve-payment", response_model=AdminOrderOut)
async def approve_payment(
    order_id: UUID,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await order_service.approve_manual_payment(db, order_id)
    await _audit(db, admin, "approve_payment", "order", order_id, {"status": order.status.value})
    await db.commit()
    return await get_order(order_id, db)


@router.post("/orders/{order_id}/refund", response_model=AdminOrderOut)
async def refund_order(
    order_id: UUID,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await order_service.refund_order(db, order_id)
    await _audit(db, admin, "refund", "order", order_id, {"status": order.status.value})
    await db.commit()
    return await get_order(order_id, db)


# ---------------- Affiliates ----------------


def _affiliate_out(affiliate: Affiliate, balances: dict[str, Decimal]) -> AdminAffiliateOut:
    return AdminAffiliateOut(
        id=affiliate.id,
        user_id=affiliate.user_id,
        user_name=affiliate.user.full_name,
        user_email=affiliate.user.email,
        referral_code=affiliate.referral_code,
        status=affiliate.status.value if hasattr(affiliate.status, "value") else str(affiliate.status),
        created_at=affiliate.created_at,
        total_earnings=balances["total_earnings"],
        available_balance=balances["available_balance"],
    )


@router.get("/affiliates", response_model=dict)
async def list_affiliates(
    params: PaginationParams = Depends(),
    affiliate_status: str | None = Query(default=None, alias="status"),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Affiliate).options(selectinload(Affiliate.user))
    count_stmt = select(func.count(Affiliate.id))
    if affiliate_status:
        stmt = stmt.where(Affiliate.status == affiliate_status)
        count_stmt = count_stmt.where(Affiliate.status == affiliate_status)
    total = int(await db.scalar(count_stmt) or 0)
    rows = (
        await db.scalars(stmt.order_by(Affiliate.created_at.desc()).limit(params.page_size).offset(params.offset))
    ).all()
    items = [_affiliate_out(row, await payout_service.balances(db, row.id)) for row in rows]
    return paginate(items, total, params)


@router.get("/affiliates/{affiliate_id}", response_model=AdminAffiliateOut)
async def get_affiliate(affiliate_id: UUID, db: AsyncSession = Depends(get_db)):
    affiliate = await db.scalar(
        select(Affiliate).options(selectinload(Affiliate.user)).where(Affiliate.id == affiliate_id)
    )
    if affiliate is None:
        raise NotFoundError("Affiliate not found.")
    return _affiliate_out(affiliate, await payout_service.balances(db, affiliate.id))


@router.post("/affiliates/{affiliate_id}/approve", response_model=AffiliateOut)
async def approve_affiliate(
    affiliate_id: UUID,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    affiliate = await db.get(Affiliate, affiliate_id)
    if affiliate is None:
        raise NotFoundError("Affiliate not found.")
    affiliate.status = AffiliateStatus.ACTIVE
    await db.flush()
    await _audit(db, admin, "approve", "affiliate", affiliate_id, {"status": "active"})
    await db.commit()
    await db.refresh(affiliate)
    return affiliate


@router.post("/affiliates/{affiliate_id}/suspend", response_model=AffiliateOut)
async def suspend_affiliate(
    affiliate_id: UUID,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    affiliate = await db.get(Affiliate, affiliate_id)
    if affiliate is None:
        raise NotFoundError("Affiliate not found.")
    affiliate.status = AffiliateStatus.SUSPENDED
    await db.flush()
    await _audit(db, admin, "suspend", "affiliate", affiliate_id, {"status": "suspended"})
    await db.commit()
    await db.refresh(affiliate)
    return affiliate


@router.get("/affiliates/{affiliate_id}/referrals", response_model=list[ReferralOut])
async def affiliate_referrals(affiliate_id: UUID, db: AsyncSession = Depends(get_db)):
    affiliate = await db.get(Affiliate, affiliate_id)
    if affiliate is None:
        raise NotFoundError("Affiliate not found.")
    rows = (
        await db.execute(
            select(
                User.id,
                User.full_name,
                User.email,
                User.created_at,
                func.count(Order.id),
                func.coalesce(func.sum(Order.amount), Decimal("0")),
            )
            .join(Order, Order.user_id == User.id)
            .where(Order.affiliate_id == affiliate.id, Order.status == OrderStatus.PAID)
            .group_by(User.id, User.full_name, User.email, User.created_at)
            .order_by(User.created_at.desc())
        )
    ).all()
    return [
        ReferralOut(
            user_id=user_id,
            full_name=full_name,
            email=email,
            joined_at=joined_at,
            order_count=int(count),
            total_amount=Decimal(str(total)),
        )
        for user_id, full_name, email, joined_at, count, total in rows
    ]


@router.get("/affiliates/{affiliate_id}/earnings", response_model=dict)
async def affiliate_earnings(affiliate_id: UUID, db: AsyncSession = Depends(get_db)):
    affiliate = await db.get(Affiliate, affiliate_id)
    if affiliate is None:
        raise NotFoundError("Affiliate not found.")
    balances = await payout_service.balances(db, affiliate.id)
    return {key: str(value) for key, value in balances.items()}


@router.post("/commissions/approve-due", response_model=dict)
async def approve_due_commissions(
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    approved = await commission_service.approve_due(db)
    await _audit(db, admin, "commission.approve_due", "Commission", None, {"count": approved})
    await db.commit()
    return {"approved": approved}


# ---------------- Payouts ----------------


@router.get("/payouts", response_model=dict)
async def list_payouts(
    params: PaginationParams = Depends(),
    payout_status: str | None = Query(default=None, alias="status"),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(PayoutRequest).options(selectinload(PayoutRequest.affiliate).selectinload(Affiliate.user))
    count_stmt = select(func.count(PayoutRequest.id))
    if payout_status:
        stmt = stmt.where(PayoutRequest.status == payout_status)
        count_stmt = count_stmt.where(PayoutRequest.status == payout_status)
    total = int(await db.scalar(count_stmt) or 0)
    rows = (
        await db.scalars(stmt.order_by(PayoutRequest.created_at.desc()).limit(params.page_size).offset(params.offset))
    ).all()
    items = []
    for row in rows:
        out = await _payout_out(row)
        items.append(out)
    return paginate(items, total, params)


async def _payout_out(row: PayoutRequest):
    from app.schemas.affiliate import PayoutOut

    return from_orm_with(
        PayoutOut,
        row,
        account_details=payout_service.account_details(row),
    )


@router.post("/payouts/{payout_id}/approve", response_model=dict)
async def approve_payout(
    payout_id: UUID,
    admin_note: str | None = Query(default=None, max_length=500),
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    payout = await payout_service.update_status(db, payout_id, PayoutStatus.APPROVED, admin_note=admin_note)
    await _audit(db, admin, "approve", "payout", payout_id, {"amount": str(payout.amount)})
    await db.commit()
    return {"id": str(payout.id), "status": payout.status.value}


@router.post("/payouts/{payout_id}/reject", response_model=dict)
async def reject_payout(
    payout_id: UUID,
    admin_note: str | None = Query(default=None, max_length=500),
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    payout = await payout_service.update_status(db, payout_id, PayoutStatus.REJECTED, admin_note=admin_note)
    await _audit(db, admin, "reject", "payout", payout_id, {"amount": str(payout.amount)})
    await db.commit()
    return {"id": str(payout.id), "status": payout.status.value}


@router.post("/payouts/{payout_id}/mark-paid", response_model=dict)
async def mark_payout_paid(
    payout_id: UUID,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    payout = await payout_service.update_status(db, payout_id, PayoutStatus.PAID)
    await _audit(db, admin, "mark_paid", "payout", payout_id, {"amount": str(payout.amount)})
    await db.commit()
    return {"id": str(payout.id), "status": payout.status.value}


# ---------------- Settings ----------------


@router.get("/settings", response_model=dict)
async def get_settings(db: AsyncSession = Depends(get_db)):
    return await setting_service.get_all(db)


@router.put("/settings/{key}", response_model=SettingOut)
async def update_setting(
    key: str,
    value: dict[str, Any] | list[Any] | str | int | float | bool | None,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if key == "captcha":
        raise ForbiddenError("Captcha keys are managed by a super administrator.")
    row = await setting_service.set_value(db, key, value)
    await _audit(db, admin, "update", "setting", key, {"value": value})
    await db.commit()
    return row


# ---------------- Reports ----------------


@router.get("/reports", response_model=ReportOut)
async def reports(
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Order)
    if date_from:
        stmt = stmt.where(Order.created_at >= date_from)
    if date_to:
        stmt = stmt.where(Order.created_at <= date_to)
    orders = (await db.scalars(stmt)).all()
    paid = [o for o in orders if o.status == OrderStatus.PAID]
    refunded = [o for o in orders if o.status == OrderStatus.REFUNDED]
    revenue = sum((Decimal(str(o.amount)) for o in paid), Decimal("0")).quantize(Decimal("0.01"))

    top_packages = (
        await db.execute(
            select(Package.name, func.count(Order.id), func.coalesce(func.sum(Order.amount), 0))
            .join(Order, Order.package_id == Package.id)
            .where(Order.status == OrderStatus.PAID)
            .group_by(Package.id, Package.name)
            .order_by(func.sum(Order.amount).desc())
            .limit(5)
        )
    ).all()
    top_affiliates = (
        await db.execute(
            select(User.full_name, func.count(Order.id), func.coalesce(func.sum(Order.amount), 0))
            .join(Affiliate, Affiliate.user_id == User.id)
            .join(Order, Order.affiliate_id == Affiliate.id)
            .where(Order.status == OrderStatus.PAID)
            .group_by(User.id, User.full_name)
            .order_by(func.sum(Order.amount).desc())
            .limit(5)
        )
    ).all()
    return ReportOut(
        revenue=revenue,
        paid_orders=len(paid),
        total_orders=len(orders),
        refunded_orders=len(refunded),
        top_packages=[
            {"name": name, "orders": int(count), "revenue": str(Decimal(str(total)))}
            for name, count, total in top_packages
        ],
        top_affiliates=[
            {"name": name, "orders": int(count), "revenue": str(Decimal(str(total)))}
            for name, count, total in top_affiliates
        ],
    )


# ---------------- Audit logs ----------------


@router.get("/audit-logs", response_model=dict)
async def audit_logs(
    params: PaginationParams = Depends(),
    action: str | None = Query(default=None, max_length=80),
    entity: str | None = Query(default=None, max_length=80),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(AuditLog).options(selectinload(AuditLog.admin))
    count_stmt = select(func.count(AuditLog.id))
    if action:
        stmt = stmt.where(AuditLog.action == action)
        count_stmt = count_stmt.where(AuditLog.action == action)
    if entity:
        stmt = stmt.where(AuditLog.entity == entity)
        count_stmt = count_stmt.where(AuditLog.entity == entity)
    total = int(await db.scalar(count_stmt) or 0)
    rows = (
        await db.scalars(stmt.order_by(AuditLog.created_at.desc()).limit(params.page_size).offset(params.offset))
    ).all()
    items = [
        from_orm_with(AuditLogOut, row, admin_email=row.admin.email) for row in rows
    ]
    return paginate(items, total, params)
