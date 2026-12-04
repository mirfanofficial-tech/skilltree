from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_captcha
from app.db.session import get_db
from app.schemas.auth import (
    ChangePasswordIn,
    ForgotPasswordIn,
    LoginIn,
    RefreshIn,
    RegisterIn,
    ResetPasswordIn,
    TokenOut,
    UserOut,
    VerifyEmailIn,
)
from app.schemas.common import MessageOut
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


def client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


@router.post(
    "/register",
    response_model=TokenOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_captcha)],
)
async def register(data: RegisterIn, request: Request, db: AsyncSession = Depends(get_db)):
    return await auth_service.register(db, data, client_ip(request))


@router.post("/login", response_model=TokenOut, dependencies=[Depends(require_captcha)])
async def login(data: LoginIn, request: Request, db: AsyncSession = Depends(get_db)):
    return await auth_service.authenticate(db, data, client_ip(request))


@router.post("/refresh", response_model=TokenOut)
async def refresh(data: RefreshIn, db: AsyncSession = Depends(get_db)):
    return await auth_service.refresh_tokens(db, data.refresh_token)


@router.post("/logout", response_model=MessageOut)
async def logout():
    # Stateless JWTs: clients discard tokens. A token denylist can be added via Redis later.
    return MessageOut(message="Logged out.")


@router.get("/me", response_model=UserOut)
async def me(current_user=Depends(get_current_user)):
    return current_user


@router.post("/verify-email", response_model=MessageOut)
async def verify_email(data: VerifyEmailIn, db: AsyncSession = Depends(get_db)):
    await auth_service.verify_email(db, data)
    return MessageOut(message="Email verified.")


@router.post("/forgot-password", response_model=MessageOut)
async def forgot_password(data: ForgotPasswordIn, db: AsyncSession = Depends(get_db)):
    await auth_service.forgot_password(db, data)
    return MessageOut(message="If the account exists, a reset link has been sent.")


@router.post("/reset-password", response_model=MessageOut)
async def reset_password(data: ResetPasswordIn, db: AsyncSession = Depends(get_db)):
    await auth_service.reset_password(db, data)
    return MessageOut(message="Password updated.")


@router.post("/change-password", response_model=MessageOut)
async def change_password(
    data: ChangePasswordIn,
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await auth_service.change_password(db, current_user, data)
    return MessageOut(message="Password updated.")
