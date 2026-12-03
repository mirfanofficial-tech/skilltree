"""KYC: members submit identity documents, administrators review them.

Details and images are encrypted before they reach the database, are never
written to the public uploads folder, and are only returned to administrators.
"""

import base64
import binascii
import hashlib
import hmac
import json
import re
from datetime import UTC, date, datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, require_admin
from app.api.v1.compat import Paging, as_uuid, iso, paginated
from app.core.config import settings
from app.core.encryption import decrypt, encrypt
from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.db.session import get_db
from app.models.kyc import KYC_APPROVED, KYC_PENDING, KYC_REJECTED, KycSubmission
from app.models.user import User
from app.services import audit_service

router = APIRouter(prefix="/compat", tags=["frontend-compat"])

MAX_IMAGE_BYTES = 2 * 1024 * 1024
SIGNATURES = {"image/jpeg": b"\xff\xd8\xff", "image/png": b"\x89PNG", "image/webp": b"RIFF"}


def _text(min_length: int, max_length: int) -> Any:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


class KycIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    fullName: Annotated[str, _text(2, 120)]
    idNumber: Annotated[str, _text(13, 15)]
    dateOfBirth: date
    phone: Annotated[str, _text(7, 20)]
    address: Annotated[str, _text(5, 300)]
    city: Annotated[str, _text(2, 80)]
    idFront: str = Field(max_length=3_000_000)
    idBack: str = Field(max_length=3_000_000)
    selfie: str = Field(max_length=3_000_000)

    @field_validator("idNumber")
    @classmethod
    def cnic(cls, value: str) -> str:
        if not re.fullmatch(r"\d{5}-?\d{7}-?\d", value):
            raise ValueError("Enter a 13 digit CNIC number.")
        digits = value.replace("-", "")
        return f"{digits[:5]}-{digits[5:12]}-{digits[12]}"

    @field_validator("dateOfBirth")
    @classmethod
    def born_in_the_past(cls, value: date) -> date:
        if not date(1900, 1, 1) <= value < date.today():
            raise ValueError("Enter a valid date of birth.")
        return value


class KycReviewIn(BaseModel):
    status: Literal["approved", "rejected"]
    note: Annotated[str, _text(0, 500)] = ""


def _check_image(value: str, label: str) -> str:
    match = re.fullmatch(r"data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)", value)
    try:
        content = base64.b64decode(match.group(2), validate=True) if match else b""
    except binascii.Error:
        content = b""
    if not match or not content.startswith(SIGNATURES[match.group(1)]):
        raise ValidationError(f"{label} must be a JPG, PNG or WebP image.")
    if len(content) > MAX_IMAGE_BYTES:
        raise ValidationError(f"{label} must be 2 MB or smaller.")
    return value


def _number_hash(number: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), number.encode(), hashlib.sha256).hexdigest()


def _own_status(row: KycSubmission | None) -> dict[str, Any]:
    if row is None:
        return {"status": "not_submitted", "note": None, "submittedAt": None, "reviewedAt": None}
    return {
        "status": row.status,
        "note": row.admin_note,
        "submittedAt": iso(row.submitted_at),
        "reviewedAt": iso(row.reviewed_at),
    }


def _summary(row: KycSubmission) -> dict[str, Any]:
    return {"id": str(row.id), "name": row.user.full_name, "email": row.user.email, **_own_status(row)}


async def _mine(db: AsyncSession, user: User) -> KycSubmission | None:
    return await db.scalar(select(KycSubmission).where(KycSubmission.user_id == user.id))


async def _find(db: AsyncSession, item_id: str) -> KycSubmission:
    uid = as_uuid(item_id)
    row = (
        await db.scalar(
            select(KycSubmission).options(selectinload(KycSubmission.user)).where(KycSubmission.id == uid)
        )
        if uid
        else None
    )
    if row is None:
        raise NotFoundError("KYC request not found.")
    return row


@router.get("/kyc")
async def my_kyc(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return _own_status(await _mine(db, current_user))


@router.post("/kyc", status_code=status.HTTP_201_CREATED)
async def submit_kyc(
    body: KycIn,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    row = await _mine(db, current_user)
    if row is not None and row.status != KYC_REJECTED:
        raise ConflictError("Your KYC is already submitted.")
    images = {
        "id_front": _check_image(body.idFront, "CNIC front"),
        "id_back": _check_image(body.idBack, "CNIC back"),
        "selfie": _check_image(body.selfie, "Selfie"),
    }
    number_hash = _number_hash(body.idNumber)
    taken = await db.scalar(
        select(KycSubmission.id).where(
            KycSubmission.id_number_hash == number_hash,
            KycSubmission.user_id != current_user.id,
            KycSubmission.status != KYC_REJECTED,
        )
    )
    if taken is not None:
        raise ConflictError("This CNIC number cannot be used. Please contact support.")

    if row is None:
        row = KycSubmission(user_id=current_user.id)
        db.add(row)
    row.status = KYC_PENDING
    row.admin_note = None
    row.reviewed_at = None
    row.submitted_at = datetime.now(UTC)
    row.id_number_hash = number_hash
    details = body.model_dump(mode="json", exclude={"idFront", "idBack", "selfie"})
    row.details = encrypt(json.dumps(details))
    for name, value in images.items():
        setattr(row, name, encrypt(value))
    await db.commit()
    return _own_status(row)


@router.get("/admin/kyc")
async def admin_list_kyc(
    paging: Paging = Depends(),
    status_filter: str | None = Query(default=None, alias="status"),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    query = select(KycSubmission)
    count = select(func.count(KycSubmission.id))
    if status_filter:
        query = query.where(KycSubmission.status == status_filter)
        count = count.where(KycSubmission.status == status_filter)
    rows = (
        await db.scalars(
            query.options(selectinload(KycSubmission.user))
            .order_by(KycSubmission.submitted_at.desc())
            .limit(paging.page_size)
            .offset((paging.page - 1) * paging.page_size)
        )
    ).all()
    return paginated([_summary(row) for row in rows], int(await db.scalar(count) or 0), paging)


@router.get("/admin/kyc/{item_id}")
async def admin_get_kyc(item_id: str, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    row = await _find(db, item_id)
    # Opening identity documents is recorded.
    await audit_service.record(db, admin.id, "kyc.viewed", "KycSubmission", row.id)
    await db.commit()
    return {
        **_summary(row),
        **json.loads(decrypt(row.details)),
        "idFront": decrypt(row.id_front),
        "idBack": decrypt(row.id_back),
        "selfie": decrypt(row.selfie),
    }


@router.patch("/admin/kyc/{item_id}")
async def admin_review_kyc(
    item_id: str,
    body: KycReviewIn,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    row = await _find(db, item_id)
    if body.status == KYC_REJECTED and not body.note:
        raise ValidationError("Give a reason so the member knows what to fix.")
    if row.status == KYC_REJECTED and body.status == KYC_APPROVED:
        raise ConflictError("A rejected request must be submitted again.")
    row.status = body.status
    row.admin_note = body.note or None
    row.reviewed_at = datetime.now(UTC)
    await audit_service.record(db, admin.id, f"kyc.{body.status}", "KycSubmission", row.id)
    await db.commit()
    return _summary(row)
