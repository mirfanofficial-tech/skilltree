from uuid import UUID

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ForbiddenError, UnauthorizedError
from app.core.permissions import permissions_of, required_for
from app.core.security import decode_token
from app.db.session import get_db
from app.models.affiliate import Affiliate, AffiliateStatus
from app.models.user import User, UserRole
from app.services import captcha_service

bearer_scheme = HTTPBearer(auto_error=False, description="JWT access token")


async def get_current_user(
    db: AsyncSession = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> User:
    if credentials is None:
        raise UnauthorizedError("Authentication required.")
    payload = decode_token(credentials.credentials, "access")
    user = await db.get(User, UUID(payload["sub"]))
    if user is None or not user.is_active:
        raise UnauthorizedError("Invalid or inactive account.")
    return user


async def require_admin(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> User:
    """An administrator whose role covers this admin route."""
    if current_user.role != UserRole.ADMIN:
        raise ForbiddenError("Administrator access required.")
    if current_user.is_super_admin:
        return current_user
    allowed = required_for(request.method, request.url.path)
    if not allowed.intersection(await permissions_of(db, current_user)):
        raise ForbiddenError("Your admin role does not allow this action.")
    return current_user


async def require_captcha(request: Request, db: AsyncSession = Depends(get_db)) -> None:
    """Check the reCAPTCHA token sent with a sign-in or sign-up, when switched on."""
    try:
        body = await request.json()
        token = str(body.get("captchaToken") or "")
    except (ValueError, AttributeError):
        token = ""
    await captcha_service.check(db, token[:4000])


async def require_super_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != UserRole.ADMIN or not current_user.is_super_admin:
        raise ForbiddenError("Super administrator access required.")
    return current_user


async def require_affiliate(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Affiliate:
    affiliate = await db.scalar(select(Affiliate).where(Affiliate.user_id == current_user.id))
    if affiliate is None or affiliate.status != AffiliateStatus.ACTIVE:
        raise ForbiddenError("An active affiliate profile is required.")
    return affiliate
