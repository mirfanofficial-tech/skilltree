"""Google reCAPTCHA (v2 checkbox) for sign-in and sign-up.

Keys are entered by a super administrator and the secret is stored encrypted.
``CAPTCHA_DISABLED=true`` in the environment switches the check off, as a way
back in if the keys stop working.
"""

import asyncio
import json
import urllib.parse
import urllib.request
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.encryption import decrypt, encrypt
from app.core.errors import ValidationError
from app.core.logging import logger
from app.services import setting_service

SETTING_KEY = "captcha"
VERIFY_URL = "https://www.google.com/recaptcha/api/siteverify"


async def config(db: AsyncSession) -> dict[str, Any]:
    return await setting_service.get(db, SETTING_KEY, {}) or {}


async def active_site_key(db: AsyncSession) -> str | None:
    """The key the forms should render, or None when no check is required."""
    saved = await config(db)
    if settings.CAPTCHA_DISABLED or not saved.get("enabled"):
        return None
    return saved.get("siteKey") or None


def stored_secret(saved: dict[str, Any]) -> str:
    try:
        return decrypt(saved["secret"]) if saved.get("secret") else ""
    except Exception:
        return ""


async def save(db: AsyncSession, *, enabled: bool, site_key: str, secret: str) -> None:
    await setting_service.set_value(
        db,
        SETTING_KEY,
        {"enabled": enabled, "siteKey": site_key, "secret": encrypt(secret) if secret else ""},
    )


def _ask_google(secret: str, token: str) -> dict[str, Any]:
    body = urllib.parse.urlencode({"secret": secret, "response": token}).encode()
    with urllib.request.urlopen(VERIFY_URL, data=body, timeout=10) as response:  # noqa: S310 - fixed https URL
        return json.load(response)


async def verify(secret: str, token: str) -> None:
    """Raise unless Google accepts the token. Fails closed if Google is unreachable."""
    if not token:
        raise ValidationError("Please complete the captcha.")
    try:
        result = await asyncio.to_thread(_ask_google, secret, token)
    except Exception as exc:
        logger.error("reCAPTCHA could not be checked", extra={"detail": str(exc)[:200]})
        raise ValidationError("The captcha could not be checked. Please try again.") from exc
    if result.get("success") is not True:
        raise ValidationError("The captcha was not accepted. Please try it again.")


async def check(db: AsyncSession, token: str) -> None:
    if await active_site_key(db) is None:
        return
    await verify(stored_secret(await config(db)), token)
