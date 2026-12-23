"""Frontend-compatible REST layer.

The React app was written against a small domain contract (camelCase JSON,
``{items,total,page,pageSize}`` pagination, virtual order numbers, etc.).  This
router serves that exact contract from the real SQL database and services, so
the UI no longer needs a localStorage mock backend.

All writes go through the same services used by the native API.  In particular,
approving a manual payment calls ``order_service.fulfill_paid_order`` which creates
enrollments and exactly one single-level commission in the same transaction.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import json
import re
from datetime import UTC, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy import String, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from starlette.datastructures import UploadFile

from app.api.deps import get_current_user, require_admin, require_captcha
from app.core.config import settings
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.core.payments import (
    DEFAULT_PAYMENT_METHODS,
    MANUAL_REFERENCE_PREFIXES,
    PAYMENT_METHOD_DESCRIPTIONS,
    PAYMENT_METHOD_LABELS,
    PAYMENT_METHODS,
    is_manual_payment_method,
)
from app.core.permissions import has_permission, permissions_of
from app.core.rate_limit import rate_limiter
from app.core.richtext import clean_html
from app.core.storage import storage
from app.db.session import get_db
from app.models.affiliate import Affiliate, AffiliateStatus
from app.models.audit import AuditLog
from app.models.commission import Commission, CommissionStatus
from app.models.course import Course, Lesson, LessonProgress
from app.models.enrollment import Enrollment
from app.models.order import Order, OrderStatus
from app.models.package import Package, PackageCourse
from app.models.payment import Payment, PaymentStatus
from app.models.payout import PayoutRequest, PayoutStatus
from app.models.product import Product
from app.models.product_order import ProductOrder
from app.models.rank import RankTier
from app.models.referral_click import ReferralClick
from app.models.user import User, UserRole
from app.schemas.auth import (
    ChangePasswordIn,
    ForgotPasswordIn,
    LoginIn,
    ResetPasswordIn,
    VerifyEmailIn,
)
from app.schemas.auth import (
    RegisterIn as BackendRegisterIn,
)
from app.schemas.catalog import (
    CourseCreateIn,
    CourseUpdateIn,
    PackageCreateIn,
    PackageUpdateIn,
)
from app.schemas.orders import OrderCreateIn
from app.services import (
    audit_service,
    auth_service,
    captcha_service,
    catalog_service,
    commission_service,
    order_service,
    payout_service,
    rank_service,
    safepay_service,
    setting_service,
)

router = APIRouter(prefix="/compat", tags=["frontend-compat"])


# ---------------------------------------------------------------------------
# Small conversion helpers
# ---------------------------------------------------------------------------


class Paging:
    def __init__(
        self,
        page: int = Query(1, ge=1),
        pageSize: int = Query(10, ge=1, le=100),
    ) -> None:
        self.page = page
        self.page_size = pageSize


def iso(value: datetime | None) -> str | None:
    return value.isoformat() if value is not None else None


def money(value: Any) -> float:
    try:
        return float(Decimal(str(value or 0)).quantize(Decimal("0.01")))
    except (InvalidOperation, ValueError, TypeError):
        return 0.0


def as_uuid(value: Any) -> UUID | None:
    try:
        return UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return None


def paginated(items: list[dict[str, Any]], total: int, paging: Paging) -> dict[str, Any]:
    return {"items": items, "total": total, "page": paging.page, "pageSize": paging.page_size}


def month_key(value: datetime | str | None) -> str:
    if isinstance(value, datetime):
        return value.strftime("%Y-%m")
    return str(value or "")[:7]


def month_label(key: str) -> str:
    try:
        return datetime.strptime(f"{key}-01", "%Y-%m-%d").strftime("%b")
    except ValueError:
        return key


def client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


def enum_value(value: Any) -> str:
    return value.value if hasattr(value, "value") else str(value)


def asset_url(request: Request, key: str | None) -> str | None:
    if not key:
        return None
    if key.startswith(("http://", "https://", "data:")):
        return key
    return f"{str(request.base_url).rstrip('/')}{storage.signed_url(key)}"


async def save_proof(data_url: str | None) -> str | None:
    """Persist the FileUpload data URL and return a private storage key."""
    if not data_url:
        return None
    if not data_url.startswith("data:"):
        return data_url[:500]
    try:
        header, encoded = data_url.split(",", 1)
        mime = header.split(":", 1)[1].split(";", 1)[0]
        content = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValidationError("The payment proof image could not be read.") from exc
    if len(content) > 5 * 1024 * 1024:
        raise ValidationError("Payment proof must be smaller than 5 MB.")
    suffix = {
        "image/png": ".png",
        "image/jpeg": ".jpg",
        "image/webp": ".webp",
    }.get(mime, ".img")
    from io import BytesIO

    upload = UploadFile(file=BytesIO(content), filename=f"proof{suffix}")
    return await storage.save(upload, "payment-proofs")


def affiliate_status(status_value: AffiliateStatus | str) -> str:
    value = enum_value(status_value)
    return "approved" if value == "active" else value


def backend_affiliate_status(value: str | None) -> AffiliateStatus:
    if value == "approved":
        return AffiliateStatus.ACTIVE
    if value == "suspended":
        return AffiliateStatus.SUSPENDED
    return AffiliateStatus.PENDING


def rank_out(tier: RankTier | None) -> dict[str, Any] | None:
    if tier is None:
        return None
    return {
        "id": str(tier.id),
        "name": tier.name,
        "slug": tier.slug,
        "minSales": money(tier.min_sales),
        "sortOrder": tier.sort_order,
        "isActive": tier.is_active,
    }


def order_status(status_value: OrderStatus | str, method: str | None = None) -> str:
    value = enum_value(status_value)
    if value == "paid" and is_manual_payment_method(method):
        return "approved"
    if value == "failed":
        return "rejected"
    return value


def backend_order_status(value: str | None) -> OrderStatus | None:
    mapping = {
        "pending": OrderStatus.PENDING,
        "paid": OrderStatus.PAID,
        "approved": OrderStatus.PAID,
        "rejected": OrderStatus.FAILED,
        "refunded": OrderStatus.REFUNDED,
    }
    return mapping.get(str(value or "").lower())


def commission_status(value: CommissionStatus | str) -> str:
    mapping = {
        "pending": "pending",
        "approved": "approved",
        "paid": "paid",
        "reversed": "refunded",
    }
    return mapping.get(enum_value(value), enum_value(value))


def payout_status(value: PayoutStatus | str) -> str:
    return "pending" if enum_value(value) == "requested" else enum_value(value)


def backend_payout_status(value: str | None) -> PayoutStatus | None:
    mapping = {
        "pending": PayoutStatus.REQUESTED,
        "approved": PayoutStatus.APPROVED,
        "rejected": PayoutStatus.REJECTED,
        "paid": PayoutStatus.PAID,
    }
    return mapping.get(str(value or "").lower())


def order_number(order: Order) -> str:
    stamp = (order.created_at or datetime.now(UTC)).strftime("%Y")
    return f"SOF-{stamp}-{str(order.id).replace('-', '')[:8].upper()}"


def generate_affiliate_code(full_name: str) -> str:
    import re
    import secrets

    base = re.sub(r"[^A-Za-z0-9]", "", full_name)[:4].upper() or "AFF"
    return f"{base}{secrets.token_hex(3).upper()}"


# ---------------------------------------------------------------------------
# ORM -> frontend shape
# ---------------------------------------------------------------------------


async def frontend_user(db: AsyncSession, user: User) -> dict[str, Any]:
    roles = [enum_value(user.role)]
    affiliate = await db.scalar(select(Affiliate).where(Affiliate.user_id == user.id))
    if affiliate is not None and "affiliate" not in roles:
        roles.append("affiliate")
    return {
        "id": str(user.id),
        "name": user.full_name,
        "email": user.email,
        "roles": roles,
        "isSuperAdmin": user.role == UserRole.ADMIN and user.is_super_admin,
        "permissions": await permissions_of(db, user),
        "status": "active" if user.is_active else "suspended",
        "emailVerified": bool(user.email_verified),
        "avatarUrl": user.avatar_url,
        "createdAt": iso(user.created_at),
        "affiliateCode": affiliate.referral_code if affiliate else None,
        "hasPackage": await commission_service.owns_package(db, user.id) if affiliate else False,
        "packageName": await commission_service.owned_package_name(db, user.id) if affiliate else None,
    }


def tokens_out(tokens: Any) -> dict[str, Any]:
    return {
        "accessToken": tokens.access_token,
        "refreshToken": tokens.refresh_token,
        "tokenType": tokens.token_type,
    }


def lesson_out(lesson: Lesson, course_id: UUID, *, private: bool, request: Request) -> dict[str, Any]:
    video = None
    if lesson.video_url and (private or lesson.is_preview):
        video = asset_url(request, lesson.video_url)
    return {
        "id": str(lesson.id),
        "courseId": str(course_id),
        "title": lesson.title,
        "description": lesson.description,
        "videoUrl": video or "",
        "durationSeconds": int(lesson.duration_sec or 0),
        "isFree": bool(lesson.is_preview),
        "sortOrder": int(lesson.position or 0),
    }


COURSE_IMAGE_NAME = re.compile(r"^[0-9a-f]{32}\.(jpg|png|webp)$")


def course_image_url(request: Request, value: str | None) -> str:
    """The address of a course thumbnail, whether it is a link or an uploaded file."""
    if not value:
        return ""
    if value.startswith("https://"):
        return value
    return f"{str(request.base_url).rstrip('/')}/api/v1/compat/course-images/{value}"


def course_out(course: Course, *, private: bool, request: Request) -> dict[str, Any]:
    lessons = sorted(course.lessons, key=lambda lesson: (lesson.position, lesson.title))
    return {
        "id": str(course.id),
        "slug": course.slug,
        "title": course.title,
        "description": course.description,
        "category": course.category or "General",
        "level": course.level or "beginner",
        "instructor": course.instructor or "SkillsTree",
        "thumbnail": course_image_url(request, course.thumbnail_url),
        "thumbnailKey": course.thumbnail_url or "",
        "status": "published" if course.is_published else "draft",
        "sortOrder": int(course.sort_order or 0),
        "lessons": [lesson_out(lesson, course.id, private=private, request=request) for lesson in lessons],
        "createdAt": iso(course.created_at),
        "updatedAt": iso(course.updated_at),
    }


def package_out(package: Package, request: Request) -> dict[str, Any]:
    links = sorted(package.course_links, key=lambda link: (link.course.sort_order, link.course.title))
    return {
        "id": str(package.id),
        "slug": package.slug,
        "name": package.name,
        "description": package.description,
        "price": money(package.price),
        "currency": package.currency,
        "commissionPercent": money(package.commission_rate),
        "networkMarketing": bool(package.network_marketing),
        "teamCommissionPercent": money(package.team_commission_rate),
        "thumbnail": course_image_url(request, package.thumbnail_url),
        "thumbnailKey": package.thumbnail_url or "",
        "courseIds": [str(link.course_id) for link in links],
        "courses": [course_out(link.course, private=False, request=request) for link in links],
        "status": "active" if package.is_active else "inactive",
        "featured": bool(package.featured),
        "sortOrder": int(package.sort_order or 0),
        "createdAt": iso(package.created_at),
        "updatedAt": iso(package.updated_at),
    }


def package_query():
    return select(Package).options(
        selectinload(Package.course_links)
        .selectinload(PackageCourse.course)
        .selectinload(Course.lessons)
    )


def course_query():
    return select(Course).options(selectinload(Course.lessons))


def order_query():
    return select(Order).options(
        selectinload(Order.user),
        selectinload(Order.package),
        selectinload(Order.payments),
        selectinload(Order.affiliate),
        selectinload(Order.commission),
    )


def order_out(order: Order, request: Request) -> dict[str, Any]:
    payments = sorted(order.payments, key=lambda row: row.created_at)
    payment = payments[0] if payments else None
    method = payment.method if payment else "gateway"
    commission = order.commission
    commission_amount = money(commission.amount) if commission and commission.status != CommissionStatus.REVERSED else 0.0
    proof = asset_url(request, payment.proof_url) if payment else None
    return {
        "id": str(order.id),
        "number": order_number(order),
        "userId": str(order.user_id),
        "packageId": str(order.package_id),
        "packageName": order.package.name if order.package else "",
        "amount": money(order.amount),
        "discountCode": order.discount_code,
        "discountAmount": money(order.discount_amount),
        "currency": order.currency,
        "commissionAmount": commission_amount,
        "affiliateId": str(order.affiliate_id) if order.affiliate_id else None,
        "affiliateCode": order.affiliate.referral_code if order.affiliate else None,
        "status": order_status(order.status, method),
        "paymentMethod": method if method in PAYMENT_METHODS else "gateway",
        "paymentReference": payment.gateway_ref if payment else None,
        "proofUrl": proof,
        "notes": order.notes,
        "createdAt": iso(order.created_at),
        "updatedAt": iso(order.updated_at),
    }


async def frontend_settings(db: AsyncSession) -> dict[str, Any]:
    raw = await setting_service.get_all(db)
    enabled = raw.get("enabled_payment_methods")
    if enabled is None:
        enabled = list(DEFAULT_PAYMENT_METHODS)
    if isinstance(enabled, str):
        enabled = [item.strip() for item in enabled.split(",") if item.strip()]
    enabled_set = set(enabled)
    online = safepay_service.configured()

    saved = raw.get("payment_accounts") or {}

    def destination(key: str) -> dict[str, str]:
        """Non-empty receiving account details for a manual payment method.

        Details saved in the admin panel replace the environment defaults.
        """
        raw_fields = saved[key] if key in saved else {
            "jazzcash": {
                "accountName": settings.JAZZCASH_ACCOUNT_NAME,
                "accountNumber": settings.JAZZCASH_NUMBER,
            },
            "easypaisa": {
                "accountName": settings.EASYPAISA_ACCOUNT_NAME,
                "accountNumber": settings.EASYPAISA_NUMBER,
            },
            "bank_transfer": {
                "accountName": settings.BANK_ACCOUNT_TITLE,
                "accountNumber": settings.BANK_ACCOUNT_NUMBER,
                "bankName": settings.BANK_NAME,
            },
        }.get(key, {})
        return {name: value.strip() for name, value in raw_fields.items() if value and value.strip()}

    methods: list[dict[str, Any]] = [
        {
            "id": "gateway",
            "name": PAYMENT_METHOD_LABELS["gateway"],
            "type": "gateway",
            "enabled": online and "gateway" in enabled_set,
            "description": PAYMENT_METHOD_DESCRIPTIONS["gateway"]
            if online
            else "Not set up yet: the Safepay keys are missing on the server.",
        }
    ]
    for key in DEFAULT_PAYMENT_METHODS:
        method: dict[str, Any] = {
            "id": key,
            "name": PAYMENT_METHOD_LABELS[key],
            "type": key,
            "enabled": key in enabled_set,
            "description": PAYMENT_METHOD_DESCRIPTIONS[key],
        }
        method.update(destination(key))
        methods.append(method)
    return {
        "defaultCommissionPercent": money(raw.get("default_commission_rate", settings.DEFAULT_COMMISSION_RATE)),
        "refundWindowDays": int(raw.get("refund_days", settings.REFUND_DAYS) or 0),
        "minimumPayout": money(raw.get("min_payout", settings.MIN_PAYOUT)),
        "deliveryFee": money(raw.get("shop_delivery_fee", 0)),
        "currency": str(raw.get("currency") or "PKR"),
        "paymentMethods": methods,
        "supportEmail": str(raw.get("support_email") or "support@skillstree.online"),
    }


def kind_filter(kind: str | None) -> list[Any]:
    """Narrow a commission query to package sales or product sales; None keeps both."""
    if kind == "product":
        return [Commission.product_order_id.is_not(None)]
    if kind == "package":
        return [Commission.order_id.is_not(None)]
    return []


async def commission_buckets(db: AsyncSession, affiliate_id: UUID, kind: str | None = None) -> dict[str, float]:
    rows = (
        await db.execute(
            select(
                Commission.status,
                func.coalesce(func.sum(Commission.amount), 0),
                func.coalesce(func.sum(Commission.paid_amount), 0),
            )
            .where(Commission.affiliate_id == affiliate_id, *kind_filter(kind))
            .group_by(Commission.status)
        )
    ).all()
    buckets = {"pending": 0.0, "approved": 0.0, "paid": 0.0}
    for status_value, total, paid_total in rows:
        key = enum_value(status_value)
        if key == "pending":
            buckets["pending"] += money(total)
        elif key == "approved":
            buckets["approved"] += money(Decimal(str(total)) - Decimal(str(paid_total)))
            buckets["paid"] += money(paid_total)
        elif key == "paid":
            buckets["paid"] += money(total)
    buckets["total"] = round(buckets["pending"] + buckets["approved"] + buckets["paid"], 2)
    return buckets


async def frontend_affiliate(
    db: AsyncSession,
    affiliate: Affiliate,
) -> dict[str, Any]:
    earnings = await commission_buckets(db, affiliate.id)
    clicks = int(
        await db.scalar(select(func.count(ReferralClick.id)).where(ReferralClick.affiliate_id == affiliate.id)) or 0
    )
    referrals_count = int(
        await db.scalar(select(func.count(Commission.id)).where(Commission.affiliate_id == affiliate.id)) or 0
    )
    rank_progress = await rank_service.progress_for_affiliate(db, affiliate)
    return {
        "id": str(affiliate.id),
        "userId": str(affiliate.user_id),
        "code": affiliate.referral_code,
        "status": affiliate_status(affiliate.status),
        "clicks": clicks,
        "joinedAt": iso(affiliate.created_at),
        "user": {
            "id": str(affiliate.user_id),
            "name": affiliate.user.full_name if affiliate.user else "",
            "email": affiliate.user.email if affiliate.user else "",
            "status": "active" if affiliate.user and affiliate.user.is_active else "suspended",
        },
        "earnings": earnings,
        "referralsCount": referrals_count,
        "totalSales": money(rank_progress["totalSales"]),
        "rank": rank_out(rank_progress["rank"]),
        "nextRank": rank_out(rank_progress["nextRank"]),
        "rankProgress": rank_progress["progress"],
        "amountToNextRank": money(rank_progress["amountToNext"]),
    }


async def referral_rows(db: AsyncSession, affiliate_id: UUID) -> list[dict[str, Any]]:
    rows = (
        await db.execute(
            select(Commission, Order, Package, Affiliate, User)
            .options(selectinload(Order.payments))
            .join(Order, Order.id == Commission.order_id)
            .join(Package, Package.id == Order.package_id)
            .join(Affiliate, Affiliate.id == Commission.affiliate_id)
            .join(User, User.id == Order.user_id)
            .where(Commission.affiliate_id == affiliate_id)
            .order_by(Commission.created_at.desc())
        )
    ).all()
    output = []
    for commission, order, package, affiliate, buyer in rows:
        method = order.payments[0].method if order.payments else "gateway"
        output.append(
            {
                "id": str(commission.id),
                "affiliateId": str(commission.affiliate_id),
                "orderId": str(commission.order_id),
                "code": affiliate.referral_code,
                "buyerName": buyer.full_name,
                "buyerEmail": buyer.email,
                "buyerJoinedAt": iso(buyer.created_at),
                "buyerVerified": buyer.email_verified,
                "date": iso(commission.created_at),
                "packageName": package.name,
                "orderAmount": money(order.amount),
                "commission": money(commission.amount),
                "status": commission_status(commission.status),
                "currency": order.currency,
                "paymentMethod": method,
            }
        )
    return output


async def product_referral_rows(db: AsyncSession, affiliate: Affiliate) -> list[dict[str, Any]]:
    """Product commissions in the same shape, for the dashboard. Only the customer's name is shared."""
    rows = (
        await db.execute(
            select(Commission, ProductOrder)
            .join(ProductOrder, ProductOrder.id == Commission.product_order_id)
            .where(Commission.affiliate_id == affiliate.id)
        )
    ).all()
    return [
        {
            "id": str(commission.id),
            "affiliateId": str(commission.affiliate_id),
            "orderId": order.number,
            "code": affiliate.referral_code,
            "buyerName": order.customer_name,
            "buyerEmail": "",
            "date": iso(commission.created_at),
            "packageName": f"{order.product_name} × {order.quantity}",
            "orderAmount": money(order.goods_total),
            "commission": money(commission.amount),
            "status": commission_status(commission.status),
            "currency": order.currency,
            "paymentMethod": order.payment_method,
        }
        for commission, order in rows
    ]


def frontend_payout(payout: PayoutRequest, request: Request) -> dict[str, Any]:
    details = payout_service.account_details(payout)
    if isinstance(details, dict):
        account = ", ".join(f"{key}: {value}" for key, value in details.items())
    else:
        account = str(details or "")
    return {
        "id": str(payout.id),
        "affiliateId": str(payout.affiliate_id),
        "affiliateName": payout.affiliate.user.full_name if payout.affiliate and payout.affiliate.user else "",
        "amount": money(payout.amount),
        "currency": "PKR",
        "status": payout_status(payout.status),
        "method": payout.method,
        "accountDetails": account,
        "notes": payout.admin_note,
        "requestedAt": iso(payout.created_at),
        "processedAt": iso(payout.processed_at),
    }


async def frontend_enrollment(db: AsyncSession, enrollment: Enrollment) -> dict[str, Any]:
    lesson_ids = list(
        (
            await db.scalars(select(Lesson.id).where(Lesson.course_id == enrollment.course_id))
        ).all()
    )
    completed_rows = (
        await db.execute(
            select(LessonProgress.lesson_id, LessonProgress.completed_at)
            .where(
                LessonProgress.user_id == enrollment.user_id,
                LessonProgress.lesson_id.in_(lesson_ids),
                LessonProgress.completed.is_(True),
            )
            .order_by(LessonProgress.completed_at.desc())
        )
    ).all()
    completed = [str(row[0]) for row in completed_rows]
    percent = round((len(completed) / len(lesson_ids)) * 100) if lesson_ids else 0
    return {
        "id": str(enrollment.id),
        "userId": str(enrollment.user_id),
        "courseId": str(enrollment.course_id),
        "courseTitle": enrollment.course.title if enrollment.course else "",
        "progressPercent": percent,
        "completedLessons": completed,
        "lastLessonId": completed[0] if completed else None,
        "enrolledAt": iso(enrollment.granted_at or enrollment.created_at),
    }


async def ensure_affiliate(db: AsyncSession, user: User) -> Affiliate:
    affiliate = await db.scalar(select(Affiliate).where(Affiliate.user_id == user.id))
    if affiliate is not None:
        return affiliate
    code = generate_affiliate_code(user.full_name)
    while await db.scalar(select(Affiliate.id).where(Affiliate.referral_code == code)):
        code = generate_affiliate_code(user.full_name)
    affiliate = Affiliate(
        user_id=user.id,
        referral_code=code,
        status=AffiliateStatus.PENDING,
    )
    db.add(affiliate)
    await db.commit()
    await db.refresh(affiliate)
    return affiliate


async def audit(
    db: AsyncSession,
    admin: User,
    action: str,
    entity: str,
    entity_id: Any = None,
    details: dict[str, Any] | None = None,
) -> None:
    await audit_service.record(db, admin.id, action, entity, entity_id, details)


# ---------------------------------------------------------------------------
# Authentication
# ---------------------------------------------------------------------------


@router.post("/auth/register", status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_captcha)])
async def register(body: dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    full_name = str(body.get("name") or body.get("full_name") or "").strip()
    email = str(body.get("email") or "").strip()
    password = str(body.get("password") or "")
    phone = str(body.get("phone") or "").strip()[:32] or None
    ref = body.get("referral_code") or body.get("referralCode")
    if ref and not await db.scalar(
        select(Affiliate.id).where(
            Affiliate.referral_code == str(ref).strip().upper(), Affiliate.status == AffiliateStatus.ACTIVE
        )
    ):
        raise ValidationError("That sponsor code was not found. Check it, or leave the field empty.")
    try:
        data = BackendRegisterIn(
            full_name=full_name,
            email=email,
            password=password,
            phone=phone,
            referral_code=str(ref) if ref else None,
        )
    except Exception as exc:
        raise ValidationError("Invalid registration details.") from exc
    tokens = await auth_service.register(db, data, client_ip(request))
    user = await db.get(User, tokens.user.id)
    if user is None:  # pragma: no cover - defensive
        raise NotFoundError("Account not found after registration.")
    return {"user": await frontend_user(db, user), "tokens": tokens_out(tokens)}


@router.get("/sponsors/{code}")
async def check_sponsor(code: str, request: Request, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    """Whether a sponsor code is real, with just enough to recognise the person (no contact details)."""
    await rate_limiter.check(f"sponsor:ip:{client_ip(request)}", 30, 60)
    affiliate = await db.scalar(
        select(Affiliate)
        .options(selectinload(Affiliate.user), selectinload(Affiliate.rank))
        .where(Affiliate.referral_code == code.strip().upper(), Affiliate.status == AffiliateStatus.ACTIVE)
    )
    if affiliate is None or affiliate.user is None:
        return {"valid": False}
    return {
        "valid": True,
        "name": short_name(affiliate.user.full_name or ""),
        "rank": affiliate.rank.name if affiliate.rank else None,
        "joined": affiliate.created_at.strftime("%b %Y") if affiliate.created_at else None,
    }


@router.post("/auth/login", dependencies=[Depends(require_captcha)])
async def login(body: dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    data = LoginIn(email=str(body.get("email") or ""), password=str(body.get("password") or ""))
    tokens = await auth_service.authenticate(db, data, client_ip(request))
    user = await db.get(User, tokens.user.id)
    if user is None:  # pragma: no cover - defensive
        raise NotFoundError("Account not found.")
    return {"user": await frontend_user(db, user), "tokens": tokens_out(tokens)}


@router.post("/auth/refresh")
async def refresh(body: dict[str, Any], db: AsyncSession = Depends(get_db)):
    token = body.get("refreshToken") or body.get("refresh_token")
    if not token:
        raise ValidationError("Refresh token is required.")
    tokens = await auth_service.refresh_tokens(db, str(token))
    return tokens_out(tokens)


@router.get("/auth/me")
async def auth_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await frontend_user(db, current_user)


@router.post("/auth/forgot-password")
async def forgot_password(body: dict[str, Any], db: AsyncSession = Depends(get_db)):
    await auth_service.forgot_password(db, ForgotPasswordIn(email=str(body.get("email") or "")))
    return {"success": True, "message": "If that email exists, a reset link is on its way."}


@router.post("/auth/reset-password")
async def reset_password(body: dict[str, Any], db: AsyncSession = Depends(get_db)):
    token = body.get("token")
    if not token:
        raise ValidationError("A password reset token is required.")
    await auth_service.reset_password(
        db,
        ResetPasswordIn(token=str(token), new_password=str(body.get("password") or body.get("newPassword") or "")),
    )
    return {"success": True, "message": "Your password has been reset."}


@router.post("/auth/verify-email")
async def verify_email(
    body: dict[str, Any],
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    token = body.get("token")
    if token:
        await auth_service.verify_email(db, VerifyEmailIn(token=str(token)))
    else:
        current_user.email_verified = True
        await db.commit()
    return {"success": True, "user": await frontend_user(db, current_user)}


@router.post("/referral/click", status_code=status.HTTP_201_CREATED)
@router.post("/public/referral/click", status_code=status.HTTP_201_CREATED)
async def referral_click(body: dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    code = str(body.get("code") or body.get("ref") or "").strip().upper()
    affiliate = await db.scalar(
        select(Affiliate).where(
            Affiliate.referral_code == code,
            Affiliate.status == AffiliateStatus.ACTIVE,
        )
    )
    if affiliate is None:
        raise NotFoundError("Referral code not found or inactive.")
    slug = str(body.get("productSlug") or "")[:200]
    product_id = await db.scalar(select(Product.id).where(Product.slug == slug)) if slug else None
    db.add(
        ReferralClick(
            affiliate_id=affiliate.id,
            product_id=product_id,
            ip_hash=hashlib.sha256((client_ip(request) or "").encode()).hexdigest()
            if client_ip(request)
            else None,
            user_agent=request.headers.get("user-agent"),
        )
    )
    await db.commit()
    return {"success": True, "message": "Referral recorded."}


# ---------------------------------------------------------------------------
# Public catalog
# ---------------------------------------------------------------------------


@router.get("/packages")
async def list_packages(
    request: Request,
    paging: Paging = Depends(),
    search: str | None = Query(default=None),
    activeOnly: bool = Query(default=False),
    featured: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
):
    stmt = package_query()
    count_stmt = select(func.count(Package.id))
    if activeOnly or featured:
        stmt = stmt.where(Package.is_active.is_(True))
        count_stmt = count_stmt.where(Package.is_active.is_(True))
    if featured:
        stmt = stmt.where(Package.featured.is_(True))
        count_stmt = count_stmt.where(Package.featured.is_(True))
    if search:
        pattern = f"%{search.strip()}%"
        condition = (
            Package.name.ilike(pattern)
            | Package.slug.ilike(pattern)
            | Package.description.ilike(pattern)
        )
        stmt = stmt.where(condition)
        count_stmt = count_stmt.where(condition)
    total = int(await db.scalar(count_stmt) or 0)
    packages = (
        await db.scalars(
            stmt.order_by(Package.sort_order.asc(), Package.name.asc())
            .limit(paging.page_size)
            .offset((paging.page - 1) * paging.page_size)
        )
    ).all()
    return paginated([package_out(package, request) for package in packages], total, paging)


@router.get("/packages/{slug}")
async def get_package(slug: str, request: Request, db: AsyncSession = Depends(get_db)):
    package_id = as_uuid(slug)
    stmt = package_query()
    stmt = stmt.where(Package.id == package_id) if package_id else stmt.where(Package.slug == slug)
    package = await db.scalar(stmt)
    if package is None or not package.is_active:
        raise NotFoundError("Package not found.")
    return package_out(package, request)


@router.get("/courses")
async def list_courses(
    request: Request,
    publishedOnly: bool = Query(default=False),
    packageId: str | None = Query(default=None),
    search: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    stmt = course_query()
    if publishedOnly:
        stmt = stmt.where(Course.is_published.is_(True))
    if packageId:
        ids = [value for value in (as_uuid(item.strip()) for item in packageId.split(",")) if value]
        stmt = stmt.where(Course.id.in_(ids))
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(Course.title.ilike(pattern) | Course.description.ilike(pattern))
    courses = (await db.scalars(stmt.order_by(Course.sort_order.asc(), Course.title.asc()))).all()
    return [course_out(course, private=False, request=request) for course in courses]


@router.get("/courses/{slug}")
async def get_course(
    slug: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    course_id = as_uuid(slug)
    stmt = course_query()
    stmt = stmt.where(Course.id == course_id) if course_id else stmt.where(Course.slug == slug)
    course = await db.scalar(stmt)
    if course is None:
        raise NotFoundError("Course not found.")
    if not course.is_published:
        raise NotFoundError("Course not found.")
    return course_out(course, private=False, request=request)


@router.get("/settings/public")
async def public_settings(db: AsyncSession = Depends(get_db)):
    data = await frontend_settings(db)
    return {
        "minimumPayout": data["minimumPayout"],
        "deliveryFee": data["deliveryFee"],
        "currency": data["currency"],
        "paymentMethods": [item for item in data["paymentMethods"] if item["enabled"]],
        "refundWindowDays": data["refundWindowDays"],
        "captchaSiteKey": await captcha_service.active_site_key(db),
    }


@router.get("/ranks")
async def public_ranks(db: AsyncSession = Depends(get_db)):
    tiers = (
        await db.scalars(
            select(RankTier)
            .where(RankTier.is_active.is_(True))
            .order_by(RankTier.min_sales.asc(), RankTier.sort_order.asc())
        )
    ).all()
    return [rank_out(tier) for tier in tiers]


@router.post("/contact")
async def contact(body: dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    """Keep the message as a lead so staff can reply, then thank the visitor."""
    from app.api.v1.compat_leads import LeadIn, save_lead

    name = str(body.get("name") or "").strip()
    if name:
        await save_lead(
            db,
            request,
            LeadIn(
                name=name,
                email=str(body.get("email") or ""),
                subject=str(body.get("subject") or ""),
                message=str(body.get("message") or ""),
                source="contact",
            ),
        )
    return {"success": True, "message": "Thanks! We will reply within two business days."}


# ---------------------------------------------------------------------------
# Current user
# ---------------------------------------------------------------------------


@router.get("/users/me")
async def get_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await frontend_user(db, current_user)


@router.patch("/users/me")
async def update_me(
    body: dict[str, Any],
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if "name" in body:
        current_user.full_name = str(body["name"]).strip() or current_user.full_name
    if body.get("avatarUrl") is not None:
        avatar = str(body["avatarUrl"]).strip()
        if avatar and (len(avatar) > 500 or not re.match(r"^https?://\S+$", avatar)):
            raise ValidationError("Enter a full image address starting with https://")
        current_user.avatar_url = avatar or None
    await db.commit()
    await db.refresh(current_user)
    return await frontend_user(db, current_user)


@router.post("/users/me/change-password")
async def change_password(
    body: dict[str, Any],
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await auth_service.change_password(
        db,
        current_user,
        ChangePasswordIn(
            current_password=str(body.get("currentPassword") or ""),
            new_password=str(body.get("newPassword") or ""),
        ),
    )
    return {"success": True, "message": "Password updated."}


@router.post("/users/me/become-affiliate", status_code=status.HTTP_201_CREATED)
async def become_affiliate(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    affiliate = await ensure_affiliate(db, current_user)
    return await frontend_affiliate(db, affiliate)


# ---------------------------------------------------------------------------
# Orders, invoices and enrollments
# ---------------------------------------------------------------------------


async def resolve_package(db: AsyncSession, value: Any) -> Package:
    package_id = as_uuid(value)
    stmt = package_query()
    stmt = stmt.where(Package.id == package_id) if package_id else stmt.where(Package.slug == str(value or ""))
    package = await db.scalar(stmt)
    if package is None or not package.is_active:
        raise NotFoundError("This package is not available.")
    return package


@router.post("/orders", status_code=status.HTTP_201_CREATED)
async def create_order(
    body: dict[str, Any],
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    package = await resolve_package(db, body.get("packageId") or body.get("package_id"))
    ref = body.get("affiliateCode") or body.get("affiliate_code") or body.get("refCode")
    method = str(body.get("paymentMethod") or "")
    # Only methods offered at checkout are accepted; all of them are paid outside the platform.
    offered = (await frontend_settings(db))["paymentMethods"]
    if not any(item["id"] == method and item["enabled"] for item in offered):
        raise ValidationError("This payment method is not available.")
    online = method == "gateway"
    reference = str(body.get("paymentReference") or "").strip()
    receipt = str(body.get("proofUrl") or "")
    if not online and not re.match(r"data:image/(png|jpeg|webp);base64,", receipt):
        raise ValidationError("Upload an image of your payment receipt.")
    if reference and not online:
        duplicate = await db.scalar(select(Payment.id).where(Payment.gateway_ref == reference[:160]))
        if duplicate is not None:
            raise ConflictError("This payment reference has already been submitted.")

    order = await order_service.create_order(
        db,
        current_user,
        OrderCreateIn(
            package_id=package.id,
            ref_code=str(ref) if ref else None,
            discount_code=str(body.get("discountCode") or "") or None,
        ),
    )
    order.notes = str(body.get("notes") or "")[:1000] or None

    checkout_url = ""
    if online:
        try:
            tracker, checkout_url = await safepay_service.start_payment(
                reference=f"pkg:{order.id}",
                amount=order.amount,
                currency=order.currency,
                return_path=f"/payment/return/package/{order.id}",
                cancel_path="/dashboard/orders",
            )
        except Exception:
            # No payment was started, so this order must not wait for one.
            order.status = OrderStatus.FAILED
            await db.commit()
            raise
        db.add(
            Payment(
                order_id=order.id,
                method=method,
                gateway_ref=tracker,
                amount=order.amount,
                status=PaymentStatus.PENDING,
            )
        )
    else:
        proof_key = await save_proof(receipt)
        prefix = MANUAL_REFERENCE_PREFIXES[method]
        db.add(
            Payment(
                order_id=order.id,
                method=method,
                gateway_ref=reference[:160] or f"{prefix}_{uuid4().hex}",
                amount=order.amount,
                status=PaymentStatus.PENDING,
                proof_url=proof_key,
            )
        )
    await db.commit()
    await db.refresh(order)

    order = await db.scalar(order_query().where(Order.id == order.id))
    if order is None:  # pragma: no cover - defensive
        raise NotFoundError("Order not found.")
    return {**order_out(order, request), "checkoutUrl": checkout_url} if online else order_out(order, request)


@router.get("/orders")
async def list_orders(
    request: Request,
    paging: Paging = Depends(),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = order_query().where(Order.user_id == current_user.id)
    count_stmt = select(func.count(Order.id)).where(Order.user_id == current_user.id)
    backend_status = backend_order_status(status_filter)
    if backend_status:
        stmt = stmt.where(Order.status == backend_status)
        count_stmt = count_stmt.where(Order.status == backend_status)
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            Order.id.cast(String).ilike(pattern) | Order.package.has(Package.name.ilike(pattern))
        )
        count_stmt = count_stmt.where(
            Order.id.cast(String).ilike(pattern) | Order.package.has(Package.name.ilike(pattern))
        )
    total = int(await db.scalar(count_stmt) or 0)
    orders = (
        await db.scalars(
            stmt.order_by(Order.created_at.desc()).limit(paging.page_size).offset((paging.page - 1) * paging.page_size)
        )
    ).all()
    return paginated([order_out(order, request) for order in orders], total, paging)


@router.get("/orders/{order_id}")
async def get_order(
    order_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(order_id)
    stmt = order_query()
    stmt = stmt.where(Order.id == uid) if uid else stmt.where(Order.id == as_uuid("00000000-0000-0000-0000-000000000000"))
    order = await db.scalar(stmt)
    if order is None or (
        order.user_id != current_user.id and not await has_permission(db, current_user, "orders.view")
    ):
        raise NotFoundError("Order not found.")
    return order_out(order, request)


@router.get("/orders/{order_id}/invoice")
async def order_invoice(
    order_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(order_id)
    order = await db.scalar(order_query().where(Order.id == uid)) if uid else None
    if order is None or (
        order.user_id != current_user.id and not await has_permission(db, current_user, "orders.view")
    ):
        raise NotFoundError("Invoice not found.")
    config = await frontend_settings(db)
    return {
        "order": order_out(order, request),
        "buyer": {
            "id": str(order.user.id),
            "name": order.user.full_name,
            "email": order.user.email,
        },
        "issuedAt": iso(order.created_at),
        "business": {
            "name": "SkillsTree",
            "email": config["supportEmail"],
            "address": "Digital learning, delivered worldwide",
        },
    }


@router.get("/enrollments")
async def list_enrollments(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Enrollment)
        .options(selectinload(Enrollment.course))
        .where(Enrollment.user_id == current_user.id, Enrollment.is_active.is_(True))
        .order_by(Enrollment.created_at.desc())
    )
    rows = (await db.scalars(stmt)).all()
    return [await frontend_enrollment(db, row) for row in rows]


@router.get("/enrollments/{course_id}")
async def enrollment_for_course(
    course_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(course_id)
    row = None
    if uid:
        row = await db.scalar(
            select(Enrollment)
            .options(selectinload(Enrollment.course))
            .where(
                Enrollment.user_id == current_user.id,
                Enrollment.course_id == uid,
                Enrollment.is_active.is_(True),
            )
        )
    return await frontend_enrollment(db, row) if row else None


@router.post("/lessons/complete")
async def complete_lesson(
    body: dict[str, Any],
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    course_id = as_uuid(body.get("courseId"))
    lesson_id = as_uuid(body.get("lessonId"))
    enrollment = None
    if course_id:
        enrollment = await db.scalar(
            select(Enrollment)
            .options(selectinload(Enrollment.course))
            .where(
                Enrollment.user_id == current_user.id,
                Enrollment.course_id == course_id,
                Enrollment.is_active.is_(True),
            )
        )
    if enrollment is None:
        raise ForbiddenError("You are not enrolled in this course.")
    lesson = await db.get(Lesson, lesson_id) if lesson_id else None
    if lesson is None or lesson.course_id != enrollment.course_id:
        raise NotFoundError("Lesson not found.")

    progress = await db.scalar(
        select(LessonProgress).where(
            LessonProgress.user_id == current_user.id,
            LessonProgress.lesson_id == lesson.id,
        )
    )
    if progress is None:
        progress = LessonProgress(user_id=current_user.id, lesson_id=lesson.id)
        db.add(progress)
    progress.completed = True
    progress.completed_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(enrollment)
    return await frontend_enrollment(db, enrollment)


# ---------------------------------------------------------------------------
# Affiliate area
# ---------------------------------------------------------------------------


@router.get("/affiliate/me")
async def affiliate_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    affiliate = await db.scalar(
        select(Affiliate)
        .options(selectinload(Affiliate.user))
        .where(Affiliate.user_id == current_user.id)
    )
    return await frontend_affiliate(db, affiliate) if affiliate else None


@router.get("/affiliate/rank")
async def affiliate_rank(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    affiliate = await ensure_affiliate(db, current_user)
    progress = await rank_service.progress_for_affiliate(db, affiliate)
    return {
        "totalSales": money(progress["totalSales"]),
        "rank": rank_out(progress["rank"]),
        "nextRank": rank_out(progress["nextRank"]),
        "rankProgress": progress["progress"],
        "amountToNextRank": money(progress["amountToNext"]),
    }


async def earning_periods(
    db: AsyncSession, affiliate_id: UUID, tz_offset: int, kind: str | None = None
) -> dict[str, float]:
    """Commission earned today, in the last 7 and 30 days and in total, by the visitor's own clock.

    ``tz_offset`` is the browser's minutes behind UTC. Reversed commissions are not counted.
    """
    local_now = datetime.now(UTC) - timedelta(minutes=tz_offset)
    midnight = local_now.replace(hour=0, minute=0, second=0, microsecond=0)
    # Start of each window, back in UTC.
    starts = {
        "today": midnight,
        "last7Days": midnight - timedelta(days=6),
        "last30Days": midnight - timedelta(days=29),
        "total": datetime(1970, 1, 1, tzinfo=UTC),
    }
    earliest = min(starts.values()) + timedelta(minutes=tz_offset)
    rows = (
        await db.execute(
            select(Commission.amount, Commission.created_at).where(
                Commission.affiliate_id == affiliate_id,
                Commission.status != CommissionStatus.REVERSED,
                Commission.created_at >= earliest,
                *kind_filter(kind),
            )
        )
    ).all()
    totals = dict.fromkeys(starts, 0.0)
    for amount, created in rows:
        when = (created if created.tzinfo else created.replace(tzinfo=UTC)) - timedelta(minutes=tz_offset)
        for key, start in starts.items():
            if when >= start:
                totals[key] += money(amount)
    return {key: round(value, 2) for key, value in totals.items()}


async def withdrawn_total(db: AsyncSession, affiliate_id: UUID) -> float:
    paid = await db.scalar(
        select(func.coalesce(func.sum(PayoutRequest.amount), 0)).where(
            PayoutRequest.affiliate_id == affiliate_id, PayoutRequest.status == PayoutStatus.PAID
        )
    )
    return money(paid)


@router.get("/affiliate/commissions")
async def affiliate_commissions(
    kind: str = Query("product", pattern="^(product|package)$"),
    tzOffset: int = Query(0, ge=-840, le=840),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Commission split by what was sold: ``product`` (shop) or ``package`` (network)."""
    affiliate = await ensure_affiliate(db, current_user)
    if kind == "package":
        await require_package(db, current_user)
        rows = await referral_rows(db, affiliate.id)
    else:
        rows = await product_referral_rows(db, affiliate)
    rows = sorted(rows, key=lambda row: row["date"], reverse=True)
    return {
        "kind": kind,
        "periods": await earning_periods(db, affiliate.id, tzOffset, kind),
        "earnings": await commission_buckets(db, affiliate.id, kind),
        "items": rows[:200],
    }


@router.get("/affiliate/dashboard")
async def affiliate_dashboard(
    tzOffset: int = Query(0, ge=-840, le=840),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    affiliate = await ensure_affiliate(db, current_user)
    affiliate_with_user = await db.scalar(
        select(Affiliate).options(selectinload(Affiliate.user)).where(Affiliate.id == affiliate.id)
    )
    if affiliate_with_user is None:
        raise NotFoundError("Affiliate profile not found.")
    referrals = sorted(
        await referral_rows(db, affiliate_with_user.id) + await product_referral_rows(db, affiliate_with_user),
        key=lambda row: row["date"],
        reverse=True,
    )
    profile = await frontend_affiliate(db, affiliate_with_user)

    clicks = profile["clicks"]
    purchases = len([row for row in referrals if row["status"] != "refunded"])
    monthly_map: dict[str, dict[str, Any]] = {}
    for row in referrals:
        key = month_key(row["date"])
        entry = monthly_map.setdefault(key, {"month": key, "earnings": 0.0, "purchases": 0})
        if row["status"] != "refunded":
            entry["earnings"] += row["commission"]
            entry["purchases"] += 1
    monthly = [
        {
            "month": month_label(key),
            "earnings": round(entry["earnings"], 2),
            "purchases": entry["purchases"],
        }
        for key, entry in sorted(monthly_map.items())[-6:]
    ]
    return {
        "profile": profile,
        "hasPackage": await commission_service.owns_package(db, current_user.id),
        "packageName": await commission_service.owned_package_name(db, current_user.id),
        "periods": await earning_periods(db, affiliate_with_user.id, tzOffset),
        "withdrawn": await withdrawn_total(db, affiliate_with_user.id),
        "stats": {
            "clicks": clicks,
            "purchases": purchases,
            "conversionRate": round((purchases / clicks) * 100, 2) if clicks else 0,
            "pending": profile["earnings"]["pending"],
            "approved": profile["earnings"]["approved"],
            "paid": profile["earnings"]["paid"],
            "total": profile["earnings"]["total"],
        },
        "monthly": monthly,
        "recentReferrals": referrals[:5],
    }


def short_name(full_name: str) -> str:
    """Shorten "Jordan Lee" to "Jordan L." so full names are not published."""
    parts = full_name.split()
    if len(parts) < 2:
        return full_name.strip() or "Affiliate"
    return f"{parts[0]} {parts[-1][0]}."


async def leaderboard_rows(
    db: AsyncSession,
    viewer_id: UUID,
    *,
    days: int | None = None,
) -> list[dict[str, Any]]:
    """Top 20 active affiliates by paid referred sales, optionally in a recent period."""
    rows_sold = rank_service.sales_rows()
    sales = func.sum(rows_sold.c.amount)
    query = (
        select(Affiliate.user_id, User.full_name, User.avatar_url, RankTier.name, sales)
        .join(User, User.id == Affiliate.user_id)
        .join(rows_sold, rows_sold.c.affiliate_id == Affiliate.id)
        .outerjoin(RankTier, RankTier.id == Affiliate.rank_id)
        .where(Affiliate.status == AffiliateStatus.ACTIVE)
        .group_by(Affiliate.id, Affiliate.user_id, User.full_name, User.avatar_url, RankTier.name)
        .having(sales > 0)
        .order_by(sales.desc(), Affiliate.id)
        .limit(20)
    )
    if days is not None:
        query = query.where(rows_sold.c.at >= datetime.now(UTC) - timedelta(days=days))
    rows = (await db.execute(query)).all()
    return [
        {
            "position": position,
            "name": short_name(full_name or ""),
            "avatarUrl": avatar_url,
            "rankName": rank_name,
            "totalSales": money(total),
            "isYou": user_id == viewer_id,
        }
        for position, (user_id, full_name, avatar_url, rank_name, total) in enumerate(rows, start=1)
    ]


async def require_package(db: AsyncSession, user: User) -> None:
    """Network features (referrals, leaderboard) are for affiliates who have bought a package."""
    if not await commission_service.owns_package(db, user.id):
        raise ForbiddenError("Buy a package to unlock your network.")


@router.get("/affiliate/leaderboard")
async def affiliate_leaderboard(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if await db.scalar(select(Affiliate.id).where(Affiliate.user_id == current_user.id)) is None:
        raise ForbiddenError("Affiliate account required.")
    await require_package(db, current_user)
    return {
        "last7Days": await leaderboard_rows(db, current_user.id, days=7),
        "last30Days": await leaderboard_rows(db, current_user.id, days=30),
        "allTime": await leaderboard_rows(db, current_user.id),
    }


@router.get("/affiliate/referrals")
async def affiliate_referrals(
    paging: Paging = Depends(),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    affiliate = await db.scalar(select(Affiliate).where(Affiliate.user_id == current_user.id))
    if affiliate is None:
        return paginated([], 0, paging)
    await require_package(db, current_user)
    rows = await referral_rows(db, affiliate.id)
    if status_filter:
        rows = [row for row in rows if row["status"] == status_filter]
    if search:
        term = search.strip().lower()
        searched = ("packageName", "code", "buyerName", "buyerEmail")
        rows = [row for row in rows if any(term in row[key].lower() for key in searched)]
    total = len(rows)
    start = (paging.page - 1) * paging.page_size
    return paginated(rows[start : start + paging.page_size], total, paging)


@router.get("/affiliate/payouts")
async def affiliate_payouts(
    request: Request,
    paging: Paging = Depends(),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    affiliate = await db.scalar(select(Affiliate).where(Affiliate.user_id == current_user.id))
    if affiliate is None:
        return paginated([], 0, paging)
    stmt = (
        select(PayoutRequest)
        .options(selectinload(PayoutRequest.affiliate).selectinload(Affiliate.user))
        .where(PayoutRequest.affiliate_id == affiliate.id)
        .order_by(PayoutRequest.created_at.desc())
    )
    rows = (await db.scalars(stmt.limit(paging.page_size).offset((paging.page - 1) * paging.page_size))).all()
    total = int(
        await db.scalar(select(func.count(PayoutRequest.id)).where(PayoutRequest.affiliate_id == affiliate.id)) or 0
    )
    return paginated([frontend_payout(row, request) for row in rows], total, paging)


@router.post("/affiliate/payouts", status_code=status.HTTP_201_CREATED)
async def request_payout(
    body: dict[str, Any],
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    affiliate = await db.scalar(select(Affiliate).where(Affiliate.user_id == current_user.id))
    if affiliate is None:
        raise ForbiddenError("You are not an affiliate yet.")
    account = body.get("accountDetails")
    if isinstance(account, str):
        try:
            details = json.loads(account)
            if not isinstance(details, dict):
                details = {"details": account}
        except json.JSONDecodeError:
            details = {"details": account}
    elif isinstance(account, dict):
        details = account
    else:
        details = {}
    payout = await payout_service.request_payout(
        db,
        affiliate,
        Decimal(str(body.get("amount") or 0)),
        str(body.get("method") or "Bank transfer"),
        details,
    )
    payout_with_affiliate = await db.scalar(
        select(PayoutRequest)
        .options(selectinload(PayoutRequest.affiliate).selectinload(Affiliate.user))
        .where(PayoutRequest.id == payout.id)
    )
    if payout_with_affiliate is None:
        raise NotFoundError("Payout request not found.")
    return frontend_payout(payout_with_affiliate, request)


# ---------------------------------------------------------------------------
# Admin: dashboard
# ---------------------------------------------------------------------------


@router.post("/admin/commissions/approve-due")
async def admin_approve_due_commissions(
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    approved = await commission_service.approve_due(db)
    await audit(db, admin, "commission.approve_due", "Commission", None, {"count": approved})
    await db.commit()
    return {"approved": approved}


@router.get("/admin/dashboard")
async def admin_dashboard(
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    orders = (
        await db.scalars(order_query().order_by(Order.created_at.desc()))
    ).all()
    paid_orders = [order for order in orders if order.status == OrderStatus.PAID]
    revenue = sum((Decimal(str(order.amount)) for order in paid_orders), Decimal("0"))

    monthly: dict[str, dict[str, Any]] = {}
    package_map: dict[str, dict[str, Any]] = {}
    for order in paid_orders:
        key = month_key(order.created_at)
        entry = monthly.setdefault(key, {"month": key, "revenue": 0.0, "orders": 0})
        entry["revenue"] += money(order.amount)
        entry["orders"] += 1
        package_id = str(order.package_id)
        row = package_map.setdefault(
            package_id,
            {"id": package_id, "name": order.package.name if order.package else "", "orders": 0, "revenue": 0.0},
        )
        row["orders"] += 1
        row["revenue"] += money(order.amount)

    affiliate_rows = (
        await db.execute(
            select(Affiliate.user_id, User.full_name, func.count(Commission.id), func.coalesce(func.sum(Commission.amount), 0))
            .join(User, User.id == Affiliate.user_id)
            .join(Commission, Commission.affiliate_id == Affiliate.id)
            .where(Commission.status != CommissionStatus.REVERSED)
            .group_by(Affiliate.user_id, User.full_name)
            .order_by(func.sum(Commission.amount).desc())
            .limit(5)
        )
    ).all()

    now = datetime.now(UTC)
    cutoff = now - timedelta(days=30)
    new_users = int(
        await db.scalar(select(func.count(User.id)).where(User.created_at >= cutoff)) or 0
    )
    active_affiliates = int(
        await db.scalar(select(func.count(Affiliate.id)).where(Affiliate.status == AffiliateStatus.ACTIVE)) or 0
    )
    status_counts = {value: 0 for value in ("pending", "approved", "paid", "rejected", "refunded")}
    for order in orders:
        status_counts[order_status(order.status, order.payments[0].method if order.payments else "gateway")] += 1

    return {
        "revenue": money(revenue),
        "productSales": money(
            await db.scalar(
                select(func.coalesce(func.sum(ProductOrder.goods_total), 0)).where(
                    ProductOrder.status.in_(rank_service.COUNTED_PRODUCT_STATUSES)
                )
            )
        ),
        "pendingProductOrders": int(
            await db.scalar(select(func.count(ProductOrder.id)).where(ProductOrder.status == "pending")) or 0
        ),
        "orders": len(orders),
        "newUsers": new_users,
        "activeAffiliates": active_affiliates,
        "revenueSeries": [
            {
                "month": month_label(key),
                "revenue": round(entry["revenue"], 2),
                "orders": entry["orders"],
            }
            for key, entry in sorted(monthly.items())[-6:]
        ],
        "topPackages": sorted(package_map.values(), key=lambda row: row["revenue"], reverse=True)[:5],
        "topAffiliates": [
            {
                "id": str(affiliate_id),
                "name": name,
                "purchases": int(count),
                "earnings": money(total),
            }
            for affiliate_id, name, count, total in affiliate_rows
        ],
        "recentOrders": [order_out(order, request) for order in orders[:6]],
        "ordersByStatus": [{"status": key, "count": value} for key, value in status_counts.items()],
    }


# ---------------------------------------------------------------------------
# Admin: catalog
# ---------------------------------------------------------------------------


def package_input(body: dict[str, Any], *, partial: bool = False) -> dict[str, Any]:
    payload: dict[str, Any] = {}
    if not partial or "name" in body:
        payload["name"] = str(body.get("name") or "")
    if not partial or "slug" in body:
        payload["slug"] = str(body.get("slug") or "")
    if not partial or "description" in body:
        payload["description"] = clean_html(str(body.get("description") or ""))
    if not partial or "price" in body:
        payload["price"] = Decimal(str(body.get("price") or 0))
    if not partial or "commissionPercent" in body:
        payload["commission_rate"] = Decimal(str(body.get("commissionPercent") or 0))
    if not partial or "networkMarketing" in body:
        payload["network_marketing"] = bool(body.get("networkMarketing"))
    if not partial or "teamCommissionPercent" in body:
        payload["team_commission_rate"] = Decimal(str(body.get("teamCommissionPercent") or 0))
    if not partial or "status" in body:
        payload["is_active"] = body.get("status", "active") != "inactive"
    if not partial or "featured" in body:
        payload["featured"] = bool(body.get("featured"))
    if not partial or "sortOrder" in body:
        payload["sort_order"] = int(body.get("sortOrder") or 0)
    if not partial or "thumbnail" in body:
        thumbnail = str(body.get("thumbnail") or "").strip()
        if thumbnail and not (
            COURSE_IMAGE_NAME.match(thumbnail) or (thumbnail.startswith("https://") and len(thumbnail) <= 500)
        ):
            raise ValidationError("The thumbnail must be an https link or an uploaded image.")
        payload["thumbnail_url"] = thumbnail or None
    if not partial or "courseIds" in body:
        ids = body.get("courseIds") or body.get("course_ids") or []
        payload["course_ids"] = [uid for item in ids if (uid := as_uuid(item)) is not None]
    return payload


@router.get("/admin/packages")
async def admin_list_packages(
    request: Request,
    paging: Paging = Depends(),
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    packages, _ = await catalog_service.list_packages(
        db,
        search=search,
        active_only=False,
        limit=1000,
        offset=0,
    )
    items = [package_out(package, request) for package in packages]
    if status_filter:
        items = [item for item in items if item["status"] == status_filter]
    total = len(items)
    start = (paging.page - 1) * paging.page_size
    return paginated(items[start : start + paging.page_size], total, paging)


@router.post("/admin/packages", status_code=status.HTTP_201_CREATED)
async def admin_create_package(
    body: dict[str, Any],
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    package = await catalog_service.create_package(db, PackageCreateIn(**package_input(body)))
    await audit(db, admin, "package.created", "Package", package.id, {"name": package.name})
    await db.commit()
    return package_out(await db.scalar(package_query().where(Package.id == package.id)), request)


@router.post("/admin/courses/{course_id}/move")
async def admin_move_course(
    course_id: UUID,
    body: dict[str, Any],
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Move a course one place up or down in the public order.

    All courses are renumbered 1, 2, 3... first, so courses that shared a number
    (or sit on another admin page) still move by exactly one place.
    """
    direction = body.get("direction")
    if direction not in ("up", "down"):
        raise ValidationError("Direction must be up or down.")
    courses = list((await db.scalars(select(Course).order_by(Course.sort_order.asc(), Course.title.asc()))).all())
    index = next((i for i, item in enumerate(courses) if item.id == course_id), None)
    if index is None:
        raise NotFoundError("Course not found.")
    target = index - 1 if direction == "up" else index + 1
    if 0 <= target < len(courses):
        courses[index], courses[target] = courses[target], courses[index]
    for position, item in enumerate(courses, start=1):
        item.sort_order = position
    await audit(db, admin, "course.moved", "Course", course_id, {"direction": direction})
    await db.commit()
    return {"moved": True, "sortOrder": next(item.sort_order for item in courses if item.id == course_id)}


@router.post("/admin/packages/reorder")
async def admin_reorder_packages(
    body: dict[str, Any],
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    ids = body.get("ids") or []
    updated = []
    for index, value in enumerate(ids):
        package_id = as_uuid(value)
        package = await db.get(Package, package_id) if package_id else None
        if package is not None:
            package.sort_order = index + 1
            updated.append(package)
    await audit(db, admin, "package.reordered", "Package", None, {"ids": ids})
    await db.commit()
    return [package_out(package, request) for package in updated]


@router.get("/admin/packages/{package_id}")
async def admin_get_package(
    package_id: str,
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(package_id)
    package = await db.scalar(package_query().where(Package.id == uid)) if uid else None
    if package is None:
        raise NotFoundError("Package not found.")
    return package_out(package, request)


@router.put("/admin/packages/{package_id}")
async def admin_update_package(
    package_id: str,
    body: dict[str, Any],
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(package_id)
    package = await db.get(Package, uid) if uid else None
    if package is None:
        raise NotFoundError("Package not found.")
    await catalog_service.update_package(db, package, PackageUpdateIn(**package_input(body, partial=True)))
    await audit(db, admin, "package.updated", "Package", package.id, {"name": package.name})
    await db.commit()
    return package_out(await db.scalar(package_query().where(Package.id == package.id)), request)


@router.patch("/admin/packages/{package_id}/status")
async def admin_package_status(
    package_id: str,
    body: dict[str, Any],
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(package_id)
    package = await db.get(Package, uid) if uid else None
    if package is None:
        raise NotFoundError("Package not found.")
    package.is_active = body.get("status") != "inactive"
    await audit(db, admin, f"package.{'active' if package.is_active else 'inactive'}", "Package", package.id)
    await db.commit()
    return package_out(await db.scalar(package_query().where(Package.id == package.id)), request)


def course_input(body: dict[str, Any], *, partial: bool = False) -> dict[str, Any]:
    payload: dict[str, Any] = {}
    fields = {
        "title": "title",
        "slug": "slug",
        "description": "description",
        "category": "category",
        "level": "level",
        "instructor": "instructor",
    }
    for key, target in fields.items():
        if not partial or key in body:
            value = body.get(key)
            if value is None and partial:
                continue
            payload[target] = clean_html(str(value or "")) if key == "description" else str(value or "")
    if not partial or "thumbnail" in body:
        thumbnail = str(body.get("thumbnail") or "").strip()
        if thumbnail and not (
            COURSE_IMAGE_NAME.match(thumbnail) or (thumbnail.startswith("https://") and len(thumbnail) <= 500)
        ):
            raise ValidationError("The thumbnail must be an https link or an uploaded image.")
        payload["thumbnail_url"] = thumbnail or None
    if not partial or "status" in body:
        payload["is_published"] = body.get("status", "draft") == "published"
    if not partial or "sortOrder" in body:
        payload["sort_order"] = int(body.get("sortOrder") or 0)
    return payload


def lesson_input(item: dict[str, Any], position: int) -> dict[str, Any]:
    title = str(item.get("title") or "").strip()
    if not title:
        raise ValidationError("Every lesson needs a title.")
    return {
        "title": title[:180],
        "description": str(item.get("description") or "").strip()[:4000],
        "video_url": str(item.get("videoUrl") or "")[:500] or None,
        "duration_sec": int(item.get("durationSeconds") or 0),
        "position": int(item.get("sortOrder") or position),
        "is_preview": bool(item.get("isFree")),
    }


async def sync_lessons(db: AsyncSession, course: Course, items: list[dict[str, Any]]) -> None:
    existing = list((await db.scalars(select(Lesson).where(Lesson.course_id == course.id))).all())
    for index, lesson in enumerate(existing):
        lesson.position = -(index + 1)
    await db.flush()
    keep: set[UUID] = set()
    for index, item in enumerate(items):
        lesson_id = as_uuid(item.get("id"))
        match = next((row for row in existing if row.id == lesson_id), None) if lesson_id else None
        data = lesson_input(item, index + 1)
        if match is None:
            match = Lesson(course_id=course.id, **data)
            db.add(match)
        else:
            # Editors receive a temporary signed link for private files; keep the stored one.
            if "/api/v1/files/" in (data["video_url"] or ""):
                data["video_url"] = match.video_url
            for key, value in data.items():
                setattr(match, key, value)
        keep.add(match.id)
        await db.flush()
    for lesson in existing:
        if lesson.id not in keep:
            await db.delete(lesson)
    await db.flush()


@router.get("/admin/courses")
async def admin_list_courses(
    request: Request,
    paging: Paging = Depends(),
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    stmt = course_query()
    if search:
        stmt = stmt.where(Course.title.ilike(f"%{search.strip()}%"))
    if status_filter == "published":
        stmt = stmt.where(Course.is_published.is_(True))
    elif status_filter == "draft":
        stmt = stmt.where(Course.is_published.is_(False))
    courses = (await db.scalars(stmt.order_by(Course.sort_order.asc(), Course.title.asc()))).all()
    total = len(courses)
    start = (paging.page - 1) * paging.page_size
    return paginated([course_out(course, private=True, request=request) for course in courses[start : start + paging.page_size]], total, paging)


@router.post("/admin/courses", status_code=status.HTTP_201_CREATED)
async def admin_create_course(
    body: dict[str, Any],
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    course = await catalog_service.create_course(db, CourseCreateIn(**course_input(body)))
    await sync_lessons(db, course, body.get("lessons") or [])
    await audit(db, admin, "course.created", "Course", course.id, {"title": course.title})
    await db.commit()
    return course_out(await db.scalar(course_query().where(Course.id == course.id)), private=True, request=request)


@router.get("/admin/courses/{course_id}")
async def admin_get_course(
    course_id: str,
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(course_id)
    course = await db.scalar(course_query().where(Course.id == uid)) if uid else None
    if course is None:
        raise NotFoundError("Course not found.")
    return course_out(course, private=True, request=request)


@router.put("/admin/courses/{course_id}")
async def admin_update_course(
    course_id: str,
    body: dict[str, Any],
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(course_id)
    course = await db.get(Course, uid) if uid else None
    if course is None:
        raise NotFoundError("Course not found.")
    await catalog_service.update_course(db, course, CourseUpdateIn(**course_input(body, partial=True)))
    if "lessons" in body:
        await sync_lessons(db, course, body.get("lessons") or [])
    await audit(db, admin, "course.updated", "Course", course.id, {"title": course.title})
    await db.commit()
    return course_out(await db.scalar(course_query().where(Course.id == course.id)), private=True, request=request)


@router.patch("/admin/courses/{course_id}/status")
async def admin_course_status(
    course_id: str,
    body: dict[str, Any],
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(course_id)
    course = await db.get(Course, uid) if uid else None
    if course is None:
        raise NotFoundError("Course not found.")
    course.is_published = body.get("status") == "published"
    await audit(db, admin, f"course.{'published' if course.is_published else 'draft'}", "Course", course.id)
    await db.commit()
    return course_out(await db.scalar(course_query().where(Course.id == course.id)), private=True, request=request)


@router.post("/admin/courses/{course_id}/lessons/reorder")
async def admin_reorder_lessons(
    course_id: str,
    body: dict[str, Any],
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(course_id)
    course = await db.scalar(course_query().where(Course.id == uid)) if uid else None
    if course is None:
        raise NotFoundError("Course not found.")
    items = []
    by_id = {str(lesson.id): lesson for lesson in course.lessons}
    for value in body.get("ids") or []:
        lesson = by_id.get(str(value))
        if lesson:
            items.append(
                {
                    "id": str(lesson.id),
                    "title": lesson.title,
                    "videoUrl": lesson.video_url,
                    "durationSeconds": lesson.duration_sec,
                    "sortOrder": 0,
                    "isFree": lesson.is_preview,
                }
            )
    await sync_lessons(db, course, items)
    await audit(db, admin, "lesson.reordered", "Course", course.id)
    await db.commit()
    return course_out(await db.scalar(course_query().where(Course.id == course.id)), private=True, request=request)


# ---------------------------------------------------------------------------
# Admin: users, orders, affiliates, payouts, settings and audit
# ---------------------------------------------------------------------------


@router.get("/admin/users")
async def admin_list_users(
    paging: Paging = Depends(),
    search: str | None = Query(default=None),
    role: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(User)
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(User.full_name.ilike(pattern) | User.email.ilike(pattern))
    if role:
        stmt = stmt.where(User.role == role)
    if status_filter == "suspended":
        stmt = stmt.where(User.is_active.is_(False))
    elif status_filter == "active":
        stmt = stmt.where(User.is_active.is_(True))
    users = (await db.scalars(stmt.order_by(User.created_at.desc()))).all()
    total = len(users)
    start = (paging.page - 1) * paging.page_size
    return paginated([await frontend_user(db, user) for user in users[start : start + paging.page_size]], total, paging)


@router.get("/admin/users/{user_id}")
async def admin_get_user(
    user_id: str,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(user_id)
    user = await db.get(User, uid) if uid else None
    if user is None:
        raise NotFoundError("User not found.")
    return await frontend_user(db, user)


@router.patch("/admin/users/{user_id}/status")
async def admin_user_status(
    user_id: str,
    body: dict[str, Any],
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(user_id)
    user = await db.get(User, uid) if uid else None
    if user is None:
        raise NotFoundError("User not found.")
    is_active = body.get("status") != "suspended"
    if user.role == UserRole.ADMIN and not is_active:
        raise ConflictError("Admin accounts cannot be suspended here.")
    user.is_active = is_active
    await audit(db, admin, f"user.{'active' if is_active else 'suspended'}", "User", user.id, {"email": user.email})
    await db.commit()
    return await frontend_user(db, user)


@router.get("/admin/orders")
async def admin_list_orders(
    request: Request,
    paging: Paging = Depends(),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    stmt = order_query()
    backend_status = backend_order_status(status_filter)
    if backend_status:
        stmt = stmt.where(Order.status == backend_status)
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            Order.id.cast(String).ilike(pattern) | Order.package.has(Package.name.ilike(pattern))
        )
    orders = (await db.scalars(stmt.order_by(Order.created_at.desc()))).all()
    total = len(orders)
    start = (paging.page - 1) * paging.page_size
    return paginated([order_out(order, request) for order in orders[start : start + paging.page_size]], total, paging)


@router.get("/admin/orders/{order_id}")
async def admin_get_order(
    order_id: str,
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(order_id)
    order = await db.scalar(order_query().where(Order.id == uid)) if uid else None
    if order is None:
        raise NotFoundError("Order not found.")
    return order_out(order, request)


@router.post("/admin/orders/{order_id}/{action}")
async def admin_order_action(
    order_id: str,
    action: str,
    body: dict[str, Any],
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    if action not in {"approve", "refund", "reject"}:
        raise NotFoundError("Unknown order action.")
    uid = as_uuid(order_id)
    order = await db.get(Order, uid) if uid else None
    if order is None:
        raise NotFoundError("Order not found.")
    notes = str(body.get("notes") or "").strip() or None
    if notes:
        order.notes = notes
    if action == "approve":
        if order.status != OrderStatus.PENDING:
            raise ConflictError("Only pending orders can be approved.")
        order = await order_service.approve_manual_payment(db, order.id)
    elif action == "refund":
        order = await order_service.refund_order(db, order.id)
    else:
        if order.status == OrderStatus.PAID:
            await order_service.refund_order(db, order.id)
        order.status = OrderStatus.FAILED
        await db.commit()
    await audit(db, admin, f"order.{action}", "Order", order.id, {"notes": notes})
    await db.commit()
    order = await db.scalar(order_query().where(Order.id == order.id))
    return order_out(order, request)


@router.get("/admin/affiliates")
async def admin_list_affiliates(
    paging: Paging = Depends(),
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Affiliate).options(selectinload(Affiliate.user))
    if status_filter:
        stmt = stmt.where(Affiliate.status == backend_affiliate_status(status_filter))
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.join(User).where(User.full_name.ilike(pattern) | Affiliate.referral_code.ilike(pattern))
    affiliates = (await db.scalars(stmt.order_by(Affiliate.created_at.desc()))).all()
    total = len(affiliates)
    start = (paging.page - 1) * paging.page_size
    items = [await frontend_affiliate(db, affiliate) for affiliate in affiliates[start : start + paging.page_size]]
    return paginated(items, total, paging)


@router.patch("/admin/affiliates/{affiliate_id}/status")
async def admin_affiliate_status(
    affiliate_id: str,
    body: dict[str, Any],
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(affiliate_id)
    affiliate = (
        await db.scalar(
            select(Affiliate).options(selectinload(Affiliate.user)).where(Affiliate.id == uid)
        )
        if uid
        else None
    )
    if affiliate is None:
        raise NotFoundError("Affiliate not found.")
    next_status = backend_affiliate_status(body.get("status"))
    affiliate.status = next_status
    await audit(db, admin, f"affiliate.{enum_value(next_status)}", "Affiliate", affiliate.id)
    await db.commit()
    return await frontend_affiliate(db, affiliate)


@router.delete("/admin/affiliates/{affiliate_id}")
async def admin_delete_affiliate(
    affiliate_id: str,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Remove an affiliate account. The person keeps their student account; accounts with money history are kept."""
    uid = as_uuid(affiliate_id)
    affiliate = await db.get(Affiliate, uid) if uid else None
    if affiliate is None:
        raise NotFoundError("Affiliate not found.")
    history = (
        await db.scalar(select(Commission.id).where(Commission.affiliate_id == affiliate.id).limit(1)),
        await db.scalar(select(PayoutRequest.id).where(PayoutRequest.affiliate_id == affiliate.id).limit(1)),
        await db.scalar(select(Order.id).where(Order.affiliate_id == affiliate.id).limit(1)),
        await db.scalar(select(ProductOrder.id).where(ProductOrder.affiliate_id == affiliate.id).limit(1)),
    )
    if any(item is not None for item in history):
        raise ConflictError("This affiliate has commissions, payouts or orders on record. Suspend the account instead.")
    # People this affiliate brought in no longer have a sponsor.
    await db.execute(
        update(User).where(User.referred_by_affiliate_id == affiliate.id).values(referred_by_affiliate_id=None)
    )
    code = affiliate.referral_code
    await audit(db, admin, "affiliate.deleted", "Affiliate", affiliate.id, {"code": code})
    await db.delete(affiliate)
    await db.commit()
    return {"deleted": True}


@router.get("/admin/affiliates/{affiliate_id}/referrals")
async def admin_affiliate_referrals(
    affiliate_id: str,
    paging: Paging = Depends(),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(affiliate_id)
    if uid is None or await db.get(Affiliate, uid) is None:
        raise NotFoundError("Affiliate not found.")
    rows = await referral_rows(db, uid)
    total = len(rows)
    start = (paging.page - 1) * paging.page_size
    return paginated(rows[start : start + paging.page_size], total, paging)


# ---------------------------------------------------------------------------
# Admin: rank tiers
# ---------------------------------------------------------------------------


def _slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")


def _rank_min_sales(body: dict[str, Any]) -> Decimal:
    try:
        return Decimal(str(body.get("minSales") or 0)).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise ValidationError("Minimum sales must be a number.") from exc


@router.get("/admin/ranks")
async def admin_list_ranks(
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    tiers = (
        await db.scalars(
            select(RankTier).order_by(RankTier.min_sales.asc(), RankTier.sort_order.asc())
        )
    ).all()
    return [rank_out(tier) for tier in tiers]


@router.post("/admin/ranks/recalculate")
async def admin_recalculate_ranks(
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    updated = await rank_service.recalculate_all(db)
    await audit(db, admin, "rank.recalculated", "RankTier", None, {"count": updated})
    await db.commit()
    return {"updated": updated}


@router.post("/admin/ranks", status_code=status.HTTP_201_CREATED)
async def admin_create_rank(
    body: dict[str, Any],
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    name = str(body.get("name") or "").strip()
    if not name:
        raise ValidationError("Rank name is required.")
    slug = _slugify(str(body.get("slug") or name))
    if not slug:
        raise ValidationError("Rank slug is required.")
    if await db.scalar(select(RankTier.id).where(RankTier.slug == slug)):
        raise ConflictError("That rank slug is already in use.")
    tier = RankTier(
        name=name,
        slug=slug,
        min_sales=_rank_min_sales(body),
        sort_order=int(body.get("sortOrder") or 0),
        is_active=bool(body.get("isActive", True)),
    )
    db.add(tier)
    await db.flush()
    await audit(db, admin, "rank.created", "RankTier", tier.id, {"name": name})
    await rank_service.recalculate_all(db)
    await db.commit()
    await db.refresh(tier)
    return rank_out(tier)


@router.put("/admin/ranks/{rank_id}")
async def admin_update_rank(
    rank_id: str,
    body: dict[str, Any],
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(rank_id)
    tier = await db.get(RankTier, uid) if uid else None
    if tier is None:
        raise NotFoundError("Rank not found.")
    if "name" in body:
        name = str(body.get("name") or "").strip()
        if not name:
            raise ValidationError("Rank name is required.")
        tier.name = name
    if "slug" in body:
        slug = _slugify(str(body.get("slug") or tier.name))
        if not slug:
            raise ValidationError("Rank slug is required.")
        clash = await db.scalar(
            select(RankTier.id).where(RankTier.slug == slug, RankTier.id != tier.id)
        )
        if clash:
            raise ConflictError("That rank slug is already in use.")
        tier.slug = slug
    if "minSales" in body:
        tier.min_sales = _rank_min_sales(body)
    if "sortOrder" in body:
        tier.sort_order = int(body.get("sortOrder") or 0)
    if "isActive" in body:
        tier.is_active = bool(body.get("isActive"))
    await db.flush()
    await audit(db, admin, "rank.updated", "RankTier", tier.id, {"name": tier.name})
    await rank_service.recalculate_all(db)
    await db.commit()
    await db.refresh(tier)
    return rank_out(tier)


@router.delete("/admin/ranks/{rank_id}")
async def admin_delete_rank(
    rank_id: str,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(rank_id)
    tier = await db.get(RankTier, uid) if uid else None
    if tier is None:
        raise NotFoundError("Rank not found.")
    await db.execute(update(Affiliate).where(Affiliate.rank_id == tier.id).values(rank_id=None))
    await db.delete(tier)
    await db.flush()
    await audit(db, admin, "rank.deleted", "RankTier", tier.id, {"name": tier.name})
    await rank_service.recalculate_all(db)
    await db.commit()
    return {"deleted": True}


@router.get("/admin/payouts")
async def admin_list_payouts(
    request: Request,
    paging: Paging = Depends(),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(PayoutRequest).options(selectinload(PayoutRequest.affiliate).selectinload(Affiliate.user))
    backend_status = backend_payout_status(status_filter)
    if backend_status:
        stmt = stmt.where(PayoutRequest.status == backend_status)
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.join(Affiliate).join(User).where(
            User.full_name.ilike(pattern) | PayoutRequest.id.cast(String).ilike(pattern)
        )
    payouts = (await db.scalars(stmt.order_by(PayoutRequest.created_at.desc()))).all()
    total = len(payouts)
    start = (paging.page - 1) * paging.page_size
    return paginated([frontend_payout(row, request) for row in payouts[start : start + paging.page_size]], total, paging)


@router.patch("/admin/payouts/{payout_id}")
async def admin_update_payout(
    payout_id: str,
    body: dict[str, Any],
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    uid = as_uuid(payout_id)
    payout = (
        await db.scalar(
            select(PayoutRequest)
            .options(selectinload(PayoutRequest.affiliate).selectinload(Affiliate.user))
            .where(PayoutRequest.id == uid)
        )
        if uid
        else None
    )
    if payout is None:
        raise NotFoundError("Payout not found.")
    next_status = backend_payout_status(body.get("status"))
    if next_status is None:
        raise ValidationError("Invalid payout status.")
    notes = body.get("notes")
    if notes is not None:
        payout.admin_note = str(notes)[:500]
    if next_status == PayoutStatus.REQUESTED:
        payout.status = next_status
        payout.processed_at = None
        await db.commit()
    else:
        payout = await payout_service.update_status(db, payout.id, next_status, admin_note=payout.admin_note)
        payout = await db.scalar(
            select(PayoutRequest)
            .options(selectinload(PayoutRequest.affiliate).selectinload(Affiliate.user))
            .where(PayoutRequest.id == payout.id)
        )
    if payout is None:
        raise NotFoundError("Payout request not found.")
    await audit(db, admin, f"payout.{payout_status(next_status)}", "Payout", payout.id, {"notes": notes})
    await db.commit()
    return frontend_payout(payout, request)


@router.get("/admin/settings")
async def admin_settings(
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    return await frontend_settings(db)


ACCOUNT_FIELDS = {"accountName": 80, "accountNumber": 60, "bankName": 80}


def payment_accounts(methods: list[Any]) -> dict[str, dict[str, str]]:
    """Receiving account details sent with the admin's payment method list."""
    accounts: dict[str, dict[str, str]] = {}
    for item in methods:
        if not isinstance(item, dict) or str(item.get("type")) not in DEFAULT_PAYMENT_METHODS:
            continue
        if not any(name in item for name in ACCOUNT_FIELDS):
            continue
        entry: dict[str, str] = {}
        for name, limit in ACCOUNT_FIELDS.items():
            value = str(item.get(name) or "").strip()
            if len(value) > limit:
                raise ValidationError("A payment account detail is too long.")
            entry[name] = value
        accounts[str(item["type"])] = entry
    return accounts


@router.put("/admin/settings")
async def admin_update_settings(
    body: dict[str, Any],
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    mapping = {
        "defaultCommissionPercent": "default_commission_rate",
        "refundWindowDays": "refund_days",
        "minimumPayout": "min_payout",
        "deliveryFee": "shop_delivery_fee",
        "currency": "currency",
        "supportEmail": "support_email",
    }
    changes: dict[str, Any] = {}
    for source, target in mapping.items():
        if source in body:
            value = body[source]
            if target == "default_commission_rate":
                value = money(value)
            elif target in {"refund_days"}:
                value = int(value)
            elif target in {"min_payout", "shop_delivery_fee"}:
                value = money(value)
                if value < 0:
                    raise ValidationError("Amounts cannot be negative.")
            await setting_service.set_value(db, target, value)
            changes[target] = value
    methods = body.get("paymentMethods")
    if isinstance(methods, list):
        requested = {
            str(item.get("type"))
            for item in methods
            if isinstance(item, dict) and item.get("enabled") and str(item.get("type")) in PAYMENT_METHODS
        }
        if not safepay_service.configured():
            requested.discard("gateway")
        enabled = [key for key in ("gateway", *DEFAULT_PAYMENT_METHODS) if key in requested]
        await setting_service.set_value(db, "enabled_payment_methods", enabled)
        changes["enabled_payment_methods"] = enabled
        accounts = payment_accounts(methods)
        if accounts:
            merged = {**(await setting_service.get(db, "payment_accounts", {}) or {}), **accounts}
            await setting_service.set_value(db, "payment_accounts", merged)
            # Recorded so a changed payment destination can be traced to an administrator.
            changes["payment_accounts"] = accounts
    await audit(db, admin, "settings.updated", "Settings", None, changes)
    await db.commit()
    return await frontend_settings(db)


@router.get("/admin/audit-logs")
async def admin_audit_logs(
    paging: Paging = Depends(),
    search: str | None = Query(default=None),
    action: str | None = Query(default=None),
    entity: str | None = Query(default=None),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(AuditLog).options(selectinload(AuditLog.admin))
    logs = (await db.scalars(stmt.order_by(AuditLog.created_at.desc()))).all()
    items = []
    for log in logs:
        if action and action.strip().lower() not in log.action.lower():
            continue
        if entity and entity.strip().lower() not in log.entity.lower():
            continue
        if search:
            term = search.strip().lower()
            haystack = f"{log.action} {log.entity} {log.admin.full_name}".lower()
            if term not in haystack:
                continue
        items.append(
            {
                "id": str(log.id),
                "actor": log.admin.full_name if log.admin else "System",
                "action": log.action,
                "entity": log.entity,
                "entityId": log.entity_id,
                "details": json.dumps(log.details, ensure_ascii=False),
                "timestamp": iso(log.created_at),
            }
        )
    total = len(items)
    start = (paging.page - 1) * paging.page_size
    return paginated(items[start : start + paging.page_size], total, paging)


@router.post("/admin/demo/reset")
async def admin_demo_reset(admin: User = Depends(require_admin)):
    """The live API is never wiped by a demo reset button."""
    return {"success": False, "message": "Live API data is persistent and cannot be reset."}
