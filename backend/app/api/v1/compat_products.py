"""The product catalog: public shop reads, admin management, categories, photos and videos.

A photo or video is either an https link to a file kept elsewhere, or a file uploaded here.
Links are only stored and handed to the browser; this server never fetches them.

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
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.core.config import settings
from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.db.session import get_db
from app.models.product import Product, ProductCategory
from app.models.user import User
from app.services import audit_service

router = APIRouter(prefix="/compat", tags=["frontend-compat"])

MAX_IMAGES = 10
MAX_VIDEOS = 5
MAX_IMAGE_BYTES = 2 * 1024 * 1024
MAX_VIDEO_BYTES = 50 * 1024 * 1024
MAX_LINK = 1000
IMAGE_NAME = re.compile(r"^[0-9a-f]{32}\.(jpg|png|webp)$")
VIDEO_NAME = re.compile(r"^[0-9a-f]{32}\.(mp4|webm)$")
# The site is served over https, where browsers block plain http pictures and videos.
LINK = re.compile(r"^https://[^\s\"'<>\\]+$")
Money = Annotated[Decimal, Field(ge=0, le=10_000_000, decimal_places=2)]


def _text(max_length: int, min_length: int = 0) -> Any:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


def _media(values: list[str], uploaded: re.Pattern[str]) -> bool:
    return all(uploaded.match(value) or (len(value) <= MAX_LINK and LINK.match(value)) for value in values)


class ProductIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: Annotated[str, _text(180, 2)]
    categoryId: UUID | None = None
    description: Annotated[str, _text(5000)] = ""
    returnPolicy: Annotated[str, _text(2000)] = ""
    price: Annotated[Decimal, Field(gt=0, le=10_000_000, decimal_places=2)]
    deliveryFee: Money = Decimal("0")
    stock: int = Field(0, ge=0, le=1_000_000)
    commissionType: Literal["percent", "fixed"] = "percent"
    commissionValue: Money = Decimal("0")
    images: list[str] = Field(default_factory=list, max_length=MAX_IMAGES)
    videos: list[str] = Field(default_factory=list, max_length=MAX_VIDEOS)
    isActive: bool = True

    @model_validator(mode="after")
    def check(self) -> "ProductIn":
        if self.commissionType == "percent" and self.commissionValue > 100:
            raise ValueError("A percentage commission cannot be more than 100.")
        if self.commissionType == "fixed" and self.commissionValue > self.price:
            raise ValueError("The commission cannot be more than the price.")
        if not _media(self.images, IMAGE_NAME):
            raise ValueError("Each photo must be an https link or an uploaded file.")
        if not _media(self.videos, VIDEO_NAME):
            raise ValueError("Each video must be an https link or an uploaded file.")
        return self


class ImageIn(BaseModel):
    image: str = Field(max_length=MAX_IMAGE_BYTES * 4 // 3 + 100)


class CategoryIn(BaseModel):
    name: Annotated[str, _text(80, 2)]
    sortOrder: int = Field(0, ge=0, le=9999)


def _folder() -> Path:
    return Path(settings.UPLOAD_DIR) / "products"


def _video_folder() -> Path:
    return Path(settings.UPLOAD_DIR) / "product-videos"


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


def _video_suffix(head: bytes) -> str | None:
    # QuickTime and HEIC files share MP4's container but do not play in most browsers.
    if head[4:8] == b"ftyp" and head[8:12] not in (b"qt  ", b"heic", b"heix", b"mif1", b"avif"):
        return "mp4"
    if head.startswith(b"\x1a\x45\xdf\xa3"):
        return "webm"
    return None


def _file_url(request: Request, route: str, value: str) -> dict[str, str]:
    if value.startswith("https://"):
        return {"key": value, "url": value}
    return {"key": value, "url": f"{str(request.base_url).rstrip('/')}/api/v1/compat/{route}/{value}"}


def _public(request: Request, row: Product) -> dict[str, Any]:
    """What any visitor sees. Commission is deliberately left out."""
    return {
        "id": str(row.id),
        "name": row.name,
        "slug": row.slug,
        "categoryId": str(row.category_id) if row.category_id else None,
        "category": row.category.name if row.category else "",
        "categoryOrder": row.category.sort_order if row.category else 0,
        "description": row.description,
        "returnPolicy": row.return_policy,
        "price": float(row.price),
        "deliveryFee": float(row.delivery_fee),
        "stock": row.stock,
        "images": [_file_url(request, "product-images", value) for value in row.images or []],
        "videos": [_file_url(request, "product-videos", value) for value in row.videos or []],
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


async def _apply(db: AsyncSession, row: Product, body: ProductIn) -> None:
    if body.categoryId and await db.get(ProductCategory, body.categoryId) is None:
        raise ValidationError("That category no longer exists. Choose another.")
    row.name = body.name
    row.category_id = body.categoryId
    row.description = body.description
    row.return_policy = body.returnPolicy
    row.price = body.price
    row.delivery_fee = body.deliveryFee
    row.stock = body.stock
    row.commission_type = body.commissionType
    row.commission_value = body.commissionValue
    row.images = list(body.images)
    row.videos = list(body.videos)
    row.is_active = body.isActive


def _remove_files(images: set[str], videos: set[str]) -> None:
    """Delete uploaded files no longer used. Links match neither pattern and are left alone."""
    for names, pattern, folder in ((images, IMAGE_NAME, _folder()), (videos, VIDEO_NAME, _video_folder())):
        for name in names:
            if pattern.match(name):
                (folder / name).unlink(missing_ok=True)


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


# A new upload always gets a new name, so browsers may keep these.
KEEP = {"Cache-Control": "public, max-age=31536000, immutable"}


@router.get("/product-images/{name}")
async def product_image(name: str):
    path = _folder() / name
    if not IMAGE_NAME.match(name) or not path.is_file():
        raise NotFoundError("Photo not found.")
    return FileResponse(path, headers=KEEP)


@router.get("/product-videos/{name}")
async def product_video(name: str):
    path = _video_folder() / name
    if not VIDEO_NAME.match(name) or not path.is_file():
        raise NotFoundError("Video not found.")
    return FileResponse(path, headers=KEEP)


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
    return _file_url(request, "product-images", name)


@router.post("/admin/product-videos", status_code=status.HTTP_201_CREATED)
async def upload_video(request: Request, admin: User = Depends(require_admin)):
    """The request body is the video file itself, written to disk as it arrives."""
    folder = _video_folder()
    folder.mkdir(parents=True, exist_ok=True)
    partial = folder / f"{uuid4().hex}.part"
    head, size = b"", 0
    try:
        with partial.open("wb") as output:
            async for chunk in request.stream():
                size += len(chunk)
                if size > MAX_VIDEO_BYTES:
                    raise ValidationError(f"That video is larger than {MAX_VIDEO_BYTES // (1024 * 1024)} MB.")
                head += chunk[: 12 - len(head)]
                output.write(chunk)
        suffix = _video_suffix(head)
        if suffix is None:
            raise ValidationError("Choose an MP4 or WebM video.")
        name = f"{uuid4().hex}.{suffix}"
        partial.replace(folder / name)
    finally:
        partial.unlink(missing_ok=True)
    return _file_url(request, "product-videos", name)


@router.post("/admin/products", status_code=status.HTTP_201_CREATED)
async def create_product(
    body: ProductIn,
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    row = Product(slug=await _new_slug(db, body.name))
    await _apply(db, row, body)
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
    images = set(row.images or []) - set(body.images)
    videos = set(row.videos or []) - set(body.videos)
    await _apply(db, row, body)
    await audit_service.record(db, admin.id, "products.updated", "Product", row.id)
    await db.commit()
    await db.refresh(row)
    _remove_files(images, videos)
    return _admin(request, row)


@router.delete("/admin/products/{product_id}")
async def delete_product(
    product_id: str, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    row = await _find(db, product_id)
    images, videos = set(row.images or []), set(row.videos or [])
    await db.delete(row)
    await audit_service.record(db, admin.id, "products.deleted", "Product", row.id)
    await db.commit()
    _remove_files(images, videos)
    return {"deleted": True}


# ---------------- Categories ----------------


def _category(row: ProductCategory, products: int) -> dict[str, Any]:
    return {"id": str(row.id), "name": row.name, "sortOrder": row.sort_order, "productCount": products}


async def _find_category(db: AsyncSession, category_id: str) -> ProductCategory:
    try:
        row = await db.get(ProductCategory, UUID(category_id))
    except ValueError:
        row = None
    if row is None:
        raise NotFoundError("Category not found.")
    return row


async def _count(db: AsyncSession, category_id: UUID) -> int:
    return await db.scalar(select(func.count(Product.id)).where(Product.category_id == category_id)) or 0


async def _free_name(db: AsyncSession, name: str, own: UUID | None = None) -> None:
    query = select(ProductCategory.id).where(func.lower(ProductCategory.name) == name.lower())
    if own:
        query = query.where(ProductCategory.id != own)
    if await db.scalar(query):
        raise ConflictError("There is already a category with that name.")


@router.get("/admin/product-categories")
async def admin_categories(admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    query = (
        select(ProductCategory, func.count(Product.id))
        .outerjoin(Product, Product.category_id == ProductCategory.id)
        .group_by(ProductCategory.id)
        .order_by(ProductCategory.sort_order, ProductCategory.name)
    )
    return [_category(row, count) for row, count in (await db.execute(query)).all()]


@router.post("/admin/product-categories", status_code=status.HTTP_201_CREATED)
async def create_category(
    body: CategoryIn, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    await _free_name(db, body.name)
    row = ProductCategory(name=body.name, sort_order=body.sortOrder)
    db.add(row)
    await db.flush()
    await audit_service.record(db, admin.id, "product_categories.created", "ProductCategory", row.id)
    await db.commit()
    await db.refresh(row)
    return _category(row, 0)


@router.put("/admin/product-categories/{category_id}")
async def update_category(
    category_id: str,
    body: CategoryIn,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    row = await _find_category(db, category_id)
    await _free_name(db, body.name, row.id)
    row.name = body.name
    row.sort_order = body.sortOrder
    await audit_service.record(db, admin.id, "product_categories.updated", "ProductCategory", row.id)
    await db.commit()
    await db.refresh(row)
    return _category(row, await _count(db, row.id))


@router.delete("/admin/product-categories/{category_id}")
async def delete_category(
    category_id: str, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    row = await _find_category(db, category_id)
    # The products stay on sale, just without a category.
    await db.execute(update(Product).where(Product.category_id == row.id).values(category_id=None))
    await db.delete(row)
    await audit_service.record(db, admin.id, "product_categories.deleted", "ProductCategory", row.id)
    await db.commit()
    return {"deleted": True}
