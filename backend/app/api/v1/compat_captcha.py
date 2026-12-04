"""reCAPTCHA keys, managed by super administrators only."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, StringConstraints
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_super_admin
from app.core.config import settings
from app.core.errors import ValidationError
from app.db.session import get_db
from app.models.user import User
from app.services import audit_service, captcha_service

router = APIRouter(prefix="/compat/admin", tags=["frontend-compat"])

# Google keys are URL-safe text; blank keeps or clears a value.
Key = Annotated[str, StringConstraints(strip_whitespace=True, max_length=100, pattern=r"^[A-Za-z0-9_-]*$")]


class CaptchaIn(BaseModel):
    enabled: bool = False
    siteKey: Key = ""
    secretKey: Key = ""
    captchaToken: str = ""


async def _out(db: AsyncSession) -> dict[str, Any]:
    saved = await captcha_service.config(db)
    return {
        "enabled": bool(saved.get("enabled")),
        "siteKey": saved.get("siteKey", ""),
        # The secret is never sent back.
        "hasSecret": bool(captcha_service.stored_secret(saved)),
        "disabledByServer": settings.CAPTCHA_DISABLED,
    }


@router.get("/captcha")
async def get_captcha(admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)):
    return await _out(db)


@router.put("/captcha")
async def save_captcha(
    body: CaptchaIn, admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)
):
    saved = await captcha_service.config(db)
    secret = body.secretKey or captcha_service.stored_secret(saved)
    if body.enabled:
        if not body.siteKey or not secret:
            raise ValidationError("Enter both the site key and the secret key.")
        # Proving the pair works first means a typo cannot lock everyone out.
        await captcha_service.verify(secret, body.captchaToken)
    await captcha_service.save(db, enabled=body.enabled, site_key=body.siteKey, secret=secret)
    await audit_service.record(
        db, admin.id, "captcha.updated", "Settings", None, {"enabled": body.enabled, "siteKey": body.siteKey}
    )
    await db.commit()
    return await _out(db)
