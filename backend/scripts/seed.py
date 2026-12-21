"""Seed an admin, sample courses, a package and business settings."""

import asyncio
import os
from decimal import Decimal

from sqlalchemy import select

import app.models  # noqa: F401  # registers every table for create_all
from app.core.config import settings
from app.core.payments import DEFAULT_PAYMENT_METHODS
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import AsyncSessionLocal, engine
from app.models.affiliate import Affiliate, AffiliateStatus
from app.models.course import Course, Lesson
from app.models.package import Package, PackageCourse
from app.models.rank import RankTier
from app.models.user import User, UserRole
from app.services import rank_service, setting_service

ADMIN_EMAIL = "admin@skilltree.com"
# Servers set SEED_PASSWORD so seeded accounts never get the well-known default.
ADMIN_PASSWORD = os.getenv("SEED_PASSWORD") or "password123"


async def seed() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as db:
        admin = await db.scalar(select(User).where(User.email == ADMIN_EMAIL))
        if admin is None:
            admin = User(
                full_name="SkillsTree Admin",
                email=ADMIN_EMAIL,
                password_hash=hash_password(ADMIN_PASSWORD),
                role=UserRole.ADMIN,
                is_super_admin=True,
                is_active=True,
                email_verified=True,
            )
            db.add(admin)

        demo_users = [
            ("student@skilltree.com", "Demo Student", UserRole.STUDENT),
            ("affiliate@skilltree.com", "Demo Affiliate", UserRole.STUDENT),
        ]
        for email, name, role in demo_users:
            user = await db.scalar(select(User).where(User.email == email))
            if user is None:
                user = User(
                    full_name=name,
                    email=email,
                    password_hash=hash_password(ADMIN_PASSWORD),
                    role=role,
                    is_active=True,
                    email_verified=True,
                )
                db.add(user)
                await db.flush()

        affiliate_user = await db.scalar(select(User).where(User.email == "affiliate@skilltree.com"))
        if affiliate_user is not None:
            affiliate = await db.scalar(select(Affiliate).where(Affiliate.user_id == affiliate_user.id))
            if affiliate is None:
                db.add(
                    Affiliate(
                        user_id=affiliate_user.id,
                        referral_code="SOF20",
                        status=AffiliateStatus.ACTIVE,
                    )
                )
                await db.flush()

        courses = []
        for title, slug, description in [
            ("Digital Marketing Basics", "digital-marketing-basics", "Learn the fundamentals of digital marketing."),
            ("Freelancing Essentials", "freelancing-essentials", "Start and grow a freelance career."),
            ("Video Editing Starter", "video-editing-starter", "Edit compelling videos with a simple workflow."),
        ]:
            course = await db.scalar(select(Course).where(Course.slug == slug))
            if course is None:
                course = Course(
                    title=title,
                    slug=slug,
                    description=description,
                    thumbnail_url=None,
                    is_published=True,
                )
                db.add(course)
                await db.flush()
                db.add(
                    Lesson(
                        course_id=course.id,
                        title=f"Welcome to {title}",
                        video_url="videos/intro.mp4",
                        duration_sec=600,
                        position=1,
                        is_preview=True,
                    )
                )
            courses.append(course)

        await db.flush()

        package_defs = [
            (
                "Basic Bundle",
                "basic-bundle",
                "Start with the essentials at an easy price.",
                "1000.00",
                1,
                "10.00",
            ),
            (
                "Standard Bundle",
                "standard-bundle",
                "Everything in Basic plus more advanced lessons.",
                "2500.00",
                2,
                "12.00",
            ),
            (
                "Premium Bundle",
                "premium-bundle",
                "The full course library at a great value.",
                "5000.00",
                3,
                "15.00",
            ),
            (
                "Ultimate Bundle",
                "ultimate-bundle",
                "Complete access with premium mentoring resources.",
                "10000.00",
                4,
                "18.00",
            ),
        ]
        for name, slug, description, price, sort_order, team_rate in package_defs:
            package = await db.scalar(select(Package).where(Package.slug == slug))
            if package is None:
                package = Package(
                    name=name,
                    slug=slug,
                    description=description,
                    price=Decimal(price),
                    currency="PKR",
                    commission_rate=Decimal("20.00"),
                    network_marketing=True,
                    team_commission_rate=Decimal(team_rate),
                    is_active=True,
                    featured=True,
                    sort_order=sort_order,
                )
                db.add(package)
                await db.flush()
                for course in courses:
                    db.add(PackageCourse(package_id=package.id, course_id=course.id))

        await setting_service.set_value(
            db, "default_commission_rate", float(settings.DEFAULT_COMMISSION_RATE)
        )
        await setting_service.set_value(db, "refund_days", settings.REFUND_DAYS)
        await setting_service.set_value(db, "min_payout", float(settings.MIN_PAYOUT))
        await setting_service.set_value(db, "enabled_payment_methods", list(DEFAULT_PAYMENT_METHODS))
        await setting_service.set_value(db, "currency", "PKR")
        await setting_service.set_value(db, "support_email", "support@skillstree.online")

        for name, slug, min_sales, sort_order in rank_service.DEFAULT_RANKS:
            tier = await db.scalar(select(RankTier).where(RankTier.slug == slug))
            if tier is None:
                db.add(
                    RankTier(
                        name=name,
                        slug=slug,
                        min_sales=Decimal(min_sales),
                        sort_order=sort_order,
                        is_active=True,
                    )
                )
        await db.flush()
        await rank_service.recalculate_all(db)

        await db.commit()
        print(f"Seed complete. Admin: {ADMIN_EMAIL}")


if __name__ == "__main__":
    asyncio.run(seed())
