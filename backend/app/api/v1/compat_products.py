"""The product catalog: public shop reads, admin management and product photos.

Served under ``/compat`` with the camelCase shapes the React app expects.
"""

import base64
import binascii
import re
from decimal import Decimal
from pathlib import Path
from typing import Annotated, Any, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Request, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.core.config import settings
from app.core.errors import NotFoundError, ValidationError
from app.db.session import get_db
from app.models.product import Product
from app.models.user import User
from app.services import audit_service

router = APIRouter(prefix="/compat", tags=["frontend-compat"])

MAX_IMAGES = 5
MAX_IMAGE_BYTES = 2 * 1024 * 1024
IMAGE_NAME = re.compile(r"^[0-9a-f]{32}\.(jpg|png|webp)$")
Money = Annotated[Decimal, Field(ge=0, le=10_000_000, decimal_places=2)]


def _text(max_length: int, min_length: int = 0) -> Any:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


class ProductIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: Annotated[str, _text(180, 2)]
    category: Annotated[str, _text(80)] = ""
    description: Annotated[str, _text(5000)] = ""
    returnPolicy: Annotated[str, _text(2000)] = ""
    price: Annotated[Decimal, Field(gt=0, le=10_000_000, decimal_places=2)]
    deliveryFee: Money = Decimal("0")
    stock: int = Field(0, ge=0, le=1_000_000)
    commissionType: Literal["percent", "fixed"] = "percent"
    commissionValue: Money = Decimal("0")
    images: list[str] = Field(default_factory=list, max_length=MAX_IMAGES)
    isActive: bool = True

    @model_validator(mode="after")
    def check(self) -> "ProductIn":
        if self.commissionType == "percent" and self.commissionValue > 100:
            raise ValueError("A percentage commission cannot be more than 100.")
        if self.commissionType == "fixed" and self.commissionValue > self.price:
            raise ValueError("The commission cannot be more than the price.")
        if any(not IMAGE_NAME.match(name) for name in self.images):
            raise ValueError("Upload each photo again.")
        return self


class ImageIn(BaseModel):
    image: str = Field(max_length=MAX_IMAGE_BYTES * 4 // 3 + 100)


def _folder() -> Path:
    return Path(settings.UPLOAD_DIR) / "products"


def read_image(data_url: str, max_bytes: int, message: str) -> tuple[bytes, str]:
    """The bytes and file suffix of an uploaded image, or a refusal."""
    match = re.match(r"^data:image/(?:png|jpeg|webp);base64,(.+)$", data_url, re.DOTALL)
    try:
        content = base64.b64decode(match.group(1), validate=True) if match else b""
    except binascii.Error:
        content = b""
    # Trust the file's first bytes rather than the type the browser claims.
    if content.startswith(b"\xff\xd8\xff"):
        suffix = "jpg"
    elif content.startswith(b"\x89PNG\r\n\x1a\n"):
        suffix = "png"
    elif content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        suffix = "webp"
    else:
        raise ValidationError(message)
    if len(content) > max_bytes:
        raise ValidationError(f"That image is larger than {max_bytes // (1024 * 1024)} MB.")
    return content, suffix


def _image(request: Request, name: str) -> dict[str, str]:
    return {"key": name, "url": f"{str(request.base_url).rstrip('/')}/api/v1/compat/product-images/{name}"}


def _public(request: Request, row: Product) -> dict[str, Any]:
    """What any visitor sees. Commission is deliberately left out."""
    return {
        "id": str(row.id),
        "name": row.name,
        "slug": row.slug,
        "category": row.category,
        "description": row.description,
        "returnPolicy": row.return_policy,
        "price": float(row.price),
        "deliveryFee": float(row.delivery_fee),
        "stock": row.stock,
        "images": [_image(request, name) for name in row.images or []],
        "createdAt": row.created_at.isoformat(),
    }


def _admin(request: Request, row: Product) -> dict[str, Any]:
    return {
        **_public(request, row),
        "commissionType": row.commission_type,
        "commissionValue": float(row.commission_value),
        "isActive": row.is_active,
    }


async def _find(db: AsyncSession, product_id: str) -> Product:
    try:
        row = await db.get(Product, UUID(product_id))
    except ValueError:
        row = None
    if row is None:
        raise NotFoundError("Product not found.")
    return row


async def _new_slug(db: AsyncSession, name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:180] or "product"
    slug, number = base, 1
    while await db.scalar(select(Product.id).where(Product.slug == slug)):
        number += 1
        slug = f"{base}-{number}"
    return slug


def _apply(row: Product, body: ProductIn) -> None:
    row.name = body.name
    row.category = body.category
    row.description = body.description
    row.return_policy = body.returnPolicy
    row.price = body.price
    row.delivery_fee = body.deliveryFee
    row.stock = body.stock
    row.commission_type = body.commissionType
    row.commission_value = body.commissionValue
    row.images = list(body.images)
    row.is_active = body.isActive


def _remove_files(names: set[str]) -> None:
    for name in names:
        if IMAGE_NAME.match(name):
            (_folder() / name).unlink(missing_ok=True)


@router.get("/products")
async def public_products(request: Request, db: AsyncSession = Depends(get_db)):
    query = select(Product).where(Product.is_active.is_(True)).order_by(Product.created_at.desc())
    return [_public(request, row) for row in (await db.scalars(query)).all()]


@router.get("/products/{slug}")
async def public_product(slug: str, request: Request, db: AsyncSession = Depends(get_db)):
    row = await db.scalar(select(Product).where(Product.slug == slug, Product.is_active.is_(True)))
    if row is None:
        raise NotFoundError("Product not found.")
    return _public(request, row)


@router.get("/product-images/{name}")
async def product_image(name: str):
    path = _folder() / name
    if not IMAGE_NAME.match(name) or not path.is_file():
        raise NotFoundError("Photo not found.")
    # A new upload always gets a new name, so browsers may keep this one.
    return FileResponse(path, headers={"Cache-Control": "public, max-age=31536000, immutable"})


@router.get("/admin/products")
async def admin_products(
    request: Request, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    query = select(Product).order_by(Product.created_at.desc())
    return [_admin(request, row) for row in (await db.scalars(query)).all()]


@router.post("/admin/product-images", status_code=status.HTTP_201_CREATED)
async def upload_image(body: ImageIn, request: Request, admin: User = Depends(require_admin)):
    content, suffix = read_image(body.image, MAX_IMAGE_BYTES, "Choose a JPG, PNG or WebP photo.")
    name = f"{uuid4().hex}.{suffix}"
    _folder().mkdir(parents=True, exist_ok=True)
    (_folder() / name).write_bytes(content)
    return _image(request, name)


@router.post("/admin/products", status_code=status.HTTP_201_CREATED)
async def create_product(
    body: ProductIn,
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    row = Product(slug=await _new_slug(db, body.name))
    _apply(row, body)
    db.add(row)
    await db.flush()
    await audit_service.record(db, admin.id, "products.created", "Product", row.id)
    await db.commit()
    await db.refresh(row)
    return _admin(request, row)


@router.put("/admin/products/{product_id}")
async def update_product(
    product_id: str,
    body: ProductIn,
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    row = await _find(db, product_id)
    dropped = set(row.images or []) - set(body.images)
    _apply(row, body)
    await audit_service.record(db, admin.id, "products.updated", "Product", row.id)
    await db.commit()
    await db.refresh(row)
    _remove_files(dropped)
    return _admin(request, row)


@router.delete("/admin/products/{product_id}")
async def delete_product(
    product_id: str, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    row = await _find(db, product_id)
    images = set(row.images or [])
    await db.delete(row)
    await audit_service.record(db, admin.id, "products.deleted", "Product", row.id)
    await db.commit()
    _remove_files(images)
    return {"deleted": True}
