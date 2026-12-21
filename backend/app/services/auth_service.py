import hashlib
from datetime import timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.email import email_service
from app.core.errors import ConflictError, ForbiddenError, RateLimitError, UnauthorizedError, ValidationError
from app.core.rate_limit import rate_limiter
from app.core.security import (
    create_access_token,
    create_email_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models.affiliate import Affiliate, AffiliateStatus
from app.models.referral_click import ReferralClick
from app.models.user import User, UserRole
from app.schemas.auth import (
    ChangePasswordIn,
    ForgotPasswordIn,
    LoginIn,
    RegisterIn,
    ResetPasswordIn,
    TokenOut,
    VerifyEmailIn,
)


def _ip_hash(ip: str | None) -> str | None:
    if not ip:
        return None
    return hashlib.sha256(ip.encode("utf-8")).hexdigest()


def _user_out(user: User):
    from app.schemas.auth import UserOut

    return UserOut.model_validate(user)


def issue_tokens(user: User) -> TokenOut:
    role = user.role.value if isinstance(user.role, UserRole) else str(user.role)
    return TokenOut(
        access_token=create_access_token(str(user.id), role),
        refresh_token=create_refresh_token(str(user.id), role),
        user=_user_out(user),
    )


async def register(db: AsyncSession, data: RegisterIn, ip: str | None = None) -> TokenOut:
    existing = await db.scalar(select(User).where(User.email == data.email.lower()))
    if existing is not None:
        raise ConflictError("An account with this email already exists.")

    user = User(
        full_name=data.full_name.strip(),
        email=data.email.lower(),
        phone=data.phone,
        password_hash=hash_password(data.password),
        role=UserRole.STUDENT,
    )
    db.add(user)
    await db.flush()

    if data.referral_code:
        affiliate = await db.scalar(
            select(Affiliate).where(
                Affiliate.referral_code == data.referral_code.strip().upper(),
                Affiliate.status == AffiliateStatus.ACTIVE,
            )
        )
        if affiliate is not None:
            user.referred_by_affiliate_id = affiliate.id
            db.add(
                ReferralClick(
                    affiliate_id=affiliate.id,
                    ip_hash=_ip_hash(ip),
                    user_agent=None,
                )
            )

    token = create_email_token(str(user.id), "verify", timedelta(days=1))
    await db.commit()
    await db.refresh(user)
    await email_service.send_verification(user.email, f"{settings.FRONTEND_ORIGIN}/verify-email?token={token}")
    return issue_tokens(user)


async def authenticate(db: AsyncSession, data: LoginIn, ip: str | None = None) -> TokenOut:
    email = data.email.lower()
    if await rate_limiter.is_locked(email):
        raise RateLimitError("Account temporarily locked. Please try again later.")
    await rate_limiter.check(
        f"login-ip:{ip or 'unknown'}",
        settings.LOGIN_RATE_LIMIT * 3,
        settings.login_window_seconds,
    )

    user = await db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(data.password, user.password_hash):
        await rate_limiter.record_failure(email)
        raise UnauthorizedError("Invalid email or password.")
    if not user.is_active:
        raise ForbiddenError("This account is suspended.")

    await rate_limiter.clear_login_state(email)
    return issue_tokens(user)


async def refresh_tokens(db: AsyncSession, refresh_token: str) -> TokenOut:
    payload = decode_token(refresh_token, "refresh")
    user = await db.get(User, UUID(payload["sub"]))
    if user is None or not user.is_active:
        raise UnauthorizedError("Invalid refresh token.")
    return issue_tokens(user)


async def verify_email(db: AsyncSession, data: VerifyEmailIn) -> bool:
    payload = decode_token(data.token, "verify")
    user = await db.get(User, UUID(payload["sub"]))
    if user is None:
        raise ValidationError("Invalid verification token.")
    user.email_verified = True
    await db.commit()
    return True


async def forgot_password(db: AsyncSession, data: ForgotPasswordIn) -> bool:
    user = await db.scalar(select(User).where(User.email == data.email.lower()))
    if user is not None:
        token = create_email_token(str(user.id), "reset", timedelta(minutes=15))
        await email_service.send_password_reset(
            user.email, f"{settings.FRONTEND_ORIGIN}/reset-password?token={token}"
        )
    return True


async def reset_password(db: AsyncSession, data: ResetPasswordIn) -> bool:
    payload = decode_token(data.token, "reset")
    user = await db.get(User, UUID(payload["sub"]))
    if user is None:
        raise ValidationError("Invalid reset token.")
    user.password_hash = hash_password(data.new_password)
    await db.commit()
    return True


async def change_password(db: AsyncSession, user: User, data: ChangePasswordIn) -> bool:
    if not verify_password(data.current_password, user.password_hash):
        raise ValidationError("Current password is incorrect.")
    user.password_hash = hash_password(data.new_password)
    await db.commit()
    return True
