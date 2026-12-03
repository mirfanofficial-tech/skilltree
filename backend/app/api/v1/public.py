import hashlib

from fastapi import APIRouter, Depends, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError
from app.core.storage import storage
from app.db.session import get_db
from app.models.affiliate import Affiliate, AffiliateStatus
from app.models.referral_click import ReferralClick
from app.schemas.catalog import CourseDetailOut, CourseOut, LessonOut, PackageDetailOut, PackageOut
from app.schemas.common import MessageOut, Paginated, PaginationParams, from_orm_with, paginate
from app.services import catalog_service

router = APIRouter(prefix="/public", tags=["public"])


class ReferralClickIn(BaseModel):
    code: str = Field(min_length=2, max_length=40)


@router.get("/packages", response_model=Paginated[PackageOut])
async def list_packages(
    params: PaginationParams = Depends(),
    search: str | None = Query(default=None, max_length=100),
    db: AsyncSession = Depends(get_db),
):
    packages, total = await catalog_service.list_packages(
        db, search=search, active_only=True, limit=params.page_size, offset=params.offset
    )
    items = [
        from_orm_with(PackageOut, package, course_count=len(package.course_links))
        for package in packages
    ]
    return paginate(items, total, params)


@router.get("/packages/{slug}", response_model=PackageDetailOut)
async def get_package(slug: str, db: AsyncSession = Depends(get_db)):
    package = await catalog_service.get_package(db, slug, active_only=True)
    courses = [CourseOut.model_validate(link.course) for link in package.course_links]
    return from_orm_with(PackageDetailOut, package, course_count=len(courses), courses=courses)


@router.get("/courses/{slug}", response_model=CourseDetailOut)
async def get_course(slug: str, db: AsyncSession = Depends(get_db)):
    course = await catalog_service.get_course(db, slug, published_only=True)
    lessons = []
    for lesson in course.lessons:
        video_url = None
        if lesson.is_preview and lesson.video_url:
            video_url = storage.signed_url(lesson.video_url)
        lessons.append(from_orm_with(LessonOut, lesson, video_url=video_url))
    return from_orm_with(CourseDetailOut, course, lessons=lessons)


@router.post("/referral/click", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
async def record_referral_click(data: ReferralClickIn, request: Request, db: AsyncSession = Depends(get_db)):
    affiliate = await db.scalar(
        select(Affiliate).where(
            Affiliate.referral_code == data.code.strip().upper(),
            Affiliate.status == AffiliateStatus.ACTIVE,
        )
    )
    if affiliate is None:
        raise NotFoundError("Referral code not found or inactive.")

    ip = request.client.host if request.client else None
    db.add(
        ReferralClick(
            affiliate_id=affiliate.id,
            ip_hash=hashlib.sha256(ip.encode("utf-8")).hexdigest() if ip else None,
            user_agent=request.headers.get("user-agent"),
        )
    )
    await db.commit()
    return MessageOut(message="Referral recorded.")
