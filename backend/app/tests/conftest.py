import os
from collections.abc import AsyncGenerator
from datetime import UTC, datetime, timedelta
from decimal import Decimal

os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///:memory:")
os.environ.setdefault("RATE_LIMIT_BACKEND", "local")
os.environ.setdefault("EMAILS_ENABLED", "false")
os.environ.setdefault("SECRET_KEY", "test-secret-key-with-at-least-32-bytes")

import pytest  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import event  # noqa: E402
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.core.rate_limit import rate_limiter  # noqa: E402
from app.core.security import create_access_token, hash_password  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.affiliate import Affiliate, AffiliateStatus  # noqa: E402
from app.models.course import Course, Lesson  # noqa: E402
from app.models.kyc import KycSubmission  # noqa: E402
from app.models.order import Order, OrderStatus  # noqa: E402
from app.models.package import Package, PackageCourse  # noqa: E402
from app.models.user import User, UserRole  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    """Each test starts with its own login allowance; they all share one test address."""
    rate_limiter._hits.clear()
    rate_limiter._counters.clear()


@pytest.fixture
async def db_session() -> AsyncGenerator:
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine.sync_engine, "connect")
    def _fk_on(dbapi_connection, _):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    maker = async_sessionmaker(engine, expire_on_commit=False, autoflush=False)
    async with maker() as session:
        yield session
    await engine.dispose()


@pytest.fixture
async def client(db_session) -> AsyncGenerator[AsyncClient, None]:
    app.dependency_overrides[get_db] = lambda: db_session
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as test_client:
        yield test_client
    app.dependency_overrides.clear()


async def create_user(
    db,
    email: str,
    role: UserRole = UserRole.STUDENT,
    *,
    full_name: str = "Test User",
    password: str = "password123",
    is_active: bool = True,
    email_verified: bool = True,
) -> User:
    user = User(
        full_name=full_name,
        email=email,
        password_hash=hash_password(password),
        role=role,
        is_super_admin=role == UserRole.ADMIN,
        is_active=is_active,
        email_verified=email_verified,
    )
    db.add(user)
    await db.flush()
    return user


async def create_course(db, slug: str = "course-one", published: bool = True) -> Course:
    course = Course(title="Course One", slug=slug, description="desc", is_published=published)
    db.add(course)
    await db.flush()
    db.add(
        Lesson(
            course_id=course.id,
            title="Lesson One",
            video_url="videos/one.mp4",
            duration_sec=100,
            position=1,
            is_preview=True,
        )
    )
    await db.flush()
    return course


async def create_package(
    db,
    courses: list[Course],
    *,
    slug: str = "bundle-one",
    price: Decimal | str = Decimal("100.00"),
    commission_rate: Decimal | str = Decimal("20.00"),
) -> Package:
    package = Package(
        name="Bundle One",
        slug=slug,
        description="desc",
        price=Decimal(str(price)),
        currency="PKR",
        commission_rate=Decimal(str(commission_rate)),
        is_active=True,
        sort_order=1,
    )
    db.add(package)
    await db.flush()
    for course in courses:
        db.add(PackageCourse(package_id=package.id, course_id=course.id))
    await db.flush()
    return package


async def create_active_affiliate(
    db, user: User, code: str = "JORDAN20", *, kyc: bool = True, package: bool = True
) -> Affiliate:
    """An approved affiliate. By default they own a package, which package commissions require."""
    affiliate = Affiliate(user_id=user.id, referral_code=code, status=AffiliateStatus.ACTIVE)
    db.add(affiliate)
    if package:
        owned = Package(
            name="Own package",
            slug=f"own-{code.lower()}",
            description="desc",
            price=Decimal("0.00"),
            currency="PKR",
            commission_rate=Decimal("0.00"),
            is_active=False,
            sort_order=99,
        )
        db.add(owned)
        await db.flush()
        db.add(
            Order(
                user_id=user.id,
                package_id=owned.id,
                amount=Decimal("0.00"),
                currency="PKR",
                status=OrderStatus.PAID,
                paid_at=datetime.now(UTC),
                commission_rate_snapshot=Decimal("0.00"),
            )
        )
    if kyc:
        db.add(
            KycSubmission(
                user_id=user.id,
                status="approved",
                details="-",
                id_number_hash=user.email[:64],
                id_front="-",
                id_back="-",
                selfie="-",
                submitted_at=datetime.now(UTC),
            )
        )
    await db.flush()
    return affiliate


def auth_headers(user: User) -> dict[str, str]:
    """Issue an access token directly so tests do not share login rate-limit state."""
    role = user.role.value if hasattr(user.role, "value") else str(user.role)
    token = create_access_token(str(user.id), role)
    return {"Authorization": f"Bearer {token}"}


def past_time(days: int) -> datetime:
    return datetime.now(UTC) - timedelta(days=days)


async def create_paid_order(
    db,
    user: User,
    package: Package,
    affiliate: Affiliate | None = None,
) -> Order:
    order = Order(
        user_id=user.id,
        package_id=package.id,
        amount=package.price,
        currency=package.currency,
        status=OrderStatus.PAID,
        affiliate_id=affiliate.id if affiliate else None,
        commission_rate_snapshot=package.commission_rate,
        paid_at=datetime.now(UTC),
    )
    db.add(order)
    await db.flush()
    return order


RECEIPT = "data:image/png;base64,iVBORw0KGgo="


async def buy_and_approve(client, db, buyer_headers: dict[str, str], body: dict) -> dict:
    """Place a manually paid order and have an administrator approve it."""
    placed = await client.post(
        "/api/v1/compat/orders",
        headers=buyer_headers,
        json={"paymentMethod": "jazzcash", "proofUrl": RECEIPT, **body},
    )
    assert placed.status_code == 201, placed.text
    assert placed.json()["status"] == "pending"
    admin = await create_user(db, f"approver-{placed.json()['id'][:8]}@example.com", UserRole.ADMIN)
    await db.commit()
    approved = await client.post(
        f"/api/v1/compat/admin/orders/{placed.json()['id']}/approve", headers=auth_headers(admin), json={}
    )
    assert approved.status_code == 200, approved.text
    return approved.json()

