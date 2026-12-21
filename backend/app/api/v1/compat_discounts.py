"""Discount codes: a public check used by the register page, and admin management."""

from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.api.v1.compat import as_uuid, audit, client_ip, resolve_package
from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.core.rate_limit import rate_limiter
from app.db.session import get_db
from app.models.discount import DISCOUNT_KINDS, DiscountCode
from app.models.package import Package
from app.models.user import User
from app.services import discount_service

router = APIRouter(prefix="/compat", tags=["frontend-compat"])


def code_out(row: DiscountCode, package_name: str | None = None) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "code": row.code,
        "kind": row.kind,
        "value": float(row.value),
        "isActive": bool(row.is_active),
        "expiresAt": row.expires_at.isoformat() if row.expires_at else None,
        "maxUses": row.max_uses,
        "usedCount": row.used_count,
        "packageId": str(row.package_id) if row.package_id else None,
        "packageName": package_name,
        "createdAt": row.created_at.isoformat(),
    }


@router.post("/discounts/check")
async def check_discount(body: dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    """What a code would take off a package. Answers 200 either way so the page can show the reason."""
    await rate_limiter.check(f"discount:ip:{client_ip(request)}", 30, 60)
    package = await resolve_package(db, body.get("packageId") or body.get("package_id"))
    try:
        row = await discount_service.find_usable(db, str(body.get("code") or ""), package)
    except ValidationError as exc:
        return {"valid": False, "message": exc.message}
    discount = discount_service.discount_for(row, package.price)
    return {
        "valid": True,
        "code": row.code,
        "discount": float(discount),
        "total": float(package.price - discount),
        "message": "Discount applied.",
    }


def parse_code_input(body: dict[str, Any]) -> dict[str, Any]:
    code = discount_service.normalise_code(body.get("code"))
    if not code or len(code) > 40 or not code.replace("-", "").replace("_", "").isalnum():
        raise ValidationError("Use letters, numbers, - or _ for the code (up to 40 characters).")
    kind = str(body.get("kind") or "percent")
    if kind not in DISCOUNT_KINDS:
        raise ValidationError("Choose a percent or a fixed amount.")
    try:
        value = Decimal(str(body.get("value")))
    except (InvalidOperation, ValueError) as exc:
        raise ValidationError("Enter the discount value.") from exc
    if value <= 0 or (kind == "percent" and value >= 100):
        raise ValidationError("A percent discount must be above 0 and below 100; an amount must be above 0.")
    expires = None
    if body.get("expiresAt"):
        try:
            expires = datetime.fromisoformat(str(body["expiresAt"]).replace("Z", "+00:00"))
        except ValueError as exc:
            raise ValidationError("The expiry date is not valid.") from exc
    max_uses = body.get("maxUses")
    max_uses = int(max_uses) if max_uses not in (None, "") else None
    if max_uses is not None and max_uses < 1:
        raise ValidationError("The usage limit must be at least 1.")
    package_id = as_uuid(body.get("packageId")) if body.get("packageId") else None
    return {
        "code": code,
        "kind": kind,
        "value": value.quantize(Decimal("0.01")),
        "is_active": bool(body.get("isActive", True)),
        "expires_at": expires,
        "max_uses": max_uses,
        "package_id": package_id,
    }


async def package_names(db: AsyncSession) -> dict[str, str]:
    return {str(pid): name for pid, name in (await db.execute(select(Package.id, Package.name))).all()}


@router.get("/admin/discounts")
async def admin_list_discounts(admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    names = await package_names(db)
    rows = (await db.scalars(select(DiscountCode).order_by(DiscountCode.created_at.desc()))).all()
    return [code_out(row, names.get(str(row.package_id))) for row in rows]


@router.post("/admin/discounts", status_code=status.HTTP_201_CREATED)
async def admin_create_discount(
    body: dict[str, Any], admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    data = parse_code_input(body)
    if await db.scalar(select(DiscountCode.id).where(DiscountCode.code == data["code"])) is not None:
        raise ConflictError("That code already exists.")
    row = DiscountCode(**data)
    db.add(row)
    await db.flush()
    await audit(db, admin, "discount.created", "DiscountCode", row.id, {"code": row.code})
    await db.commit()
    await db.refresh(row)
    return code_out(row, (await package_names(db)).get(str(row.package_id)))


@router.put("/admin/discounts/{discount_id}")
async def admin_update_discount(
    discount_id: str, body: dict[str, Any], admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    row = await db.get(DiscountCode, as_uuid(discount_id)) if as_uuid(discount_id) else None
    if row is None:
        raise NotFoundError("Discount code not found.")
    data = parse_code_input({**code_out(row), **body})
    clash = await db.scalar(
        select(DiscountCode.id).where(DiscountCode.code == data["code"], DiscountCode.id != row.id)
    )
    if clash is not None:
        raise ConflictError("That code already exists.")
    for key, value in data.items():
        setattr(row, key, value)
    await audit(db, admin, "discount.updated", "DiscountCode", row.id, {"code": row.code})
    await db.commit()
    await db.refresh(row)
    return code_out(row, (await package_names(db)).get(str(row.package_id)))


@router.delete("/admin/discounts/{discount_id}")
async def admin_delete_discount(
    discount_id: str, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    row = await db.get(DiscountCode, as_uuid(discount_id)) if as_uuid(discount_id) else None
    if row is None:
        raise NotFoundError("Discount code not found.")
    await audit(db, admin, "discount.deleted", "DiscountCode", row.id, {"code": row.code})
    await db.delete(row)
    await db.commit()
    return {"deleted": True}
