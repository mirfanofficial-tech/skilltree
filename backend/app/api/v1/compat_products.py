"""The product catalog: public shop reads, admin management, categories, photos and videos.

A photo is an https link to a file kept elsewhere, or a file uploaded here. Videos are links only.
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
from app.core.richtext import clean_html
from app.db.session import get_db
from app.models.product import Product, ProductCategory
from app.models.product_order import ProductOrder, ProductOrderItem, ProductReview
from app.models.setting import Setting
from app.models.user import User
from app.services import audit_service, setting_service
from app.services.rank_service import COUNTED_PRODUCT_STATUSES

router = APIRouter(prefix="/compat", tags=["frontend-compat"])

MAX_IMAGES = 10
MAX_VIDEOS = 5
MAX_IMAGE_BYTES = 2 * 1024 * 1024
MAX_LINK = 1000
IMAGE_NAME = re.compile(r"^[0-9a-f]{32}\.(jpg|png|webp)$")
# The site is served over https, where browsers block plain http pictures and videos.
LINK = re.compile(r"^https://[^\s\"'<>\\]+$")
Money = Annotated[Decimal, Field(ge=0, le=10_000_000, decimal_places=2)]


def _text(max_length: int, min_length: int = 0) -> Any:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


def _is_link(value: str) -> bool:
    return len(value) <= MAX_LINK and bool(LINK.match(value))


class ProductIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: Annotated[str, _text(180, 2)]
    categoryId: UUID | None = None
    description: Annotated[str, _text(20000)] = ""
    returnPolicy: Annotated[str, _text(10000)] = ""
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
        if not all(IMAGE_NAME.match(value) or _is_link(value) for value in self.images):
            raise ValueError("Each photo must be an https link or an uploaded file.")
        if not all(_is_link(value) for value in self.videos):
            raise ValueError("Each video must be an https link.")
        return self


class ImageIn(BaseModel):
    image: str = Field(max_length=MAX_IMAGE_BYTES * 4 // 3 + 100)


class CategoryIn(BaseModel):
    name: Annotated[str, _text(80, 2)]
    sortOrder: int = Field(0, ge=0, le=9999)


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


def _image(request: Request, value: str) -> dict[str, str]:
    if value.startswith("https://"):
        return {"key": value, "url": value}
    return {"key": value, "url": f"{str(request.base_url).rstrip('/')}/api/v1/compat/product-images/{value}"}


Stats = dict[UUID, dict[str, Any]]


async def product_stats(db: AsyncSession, ids: list[UUID] | None = None) -> Stats:
    """Units sold and the average star rating, for the shop's filters and badges.

    Only orders whose payment was confirmed and not later cancelled or returned count as sales.
    Reviews an admin has hidden are left out.
    """
    sold = select(ProductOrderItem.product_id, func.sum(ProductOrderItem.quantity)).join(
        ProductOrder, ProductOrder.id == ProductOrderItem.order_id
    ).where(ProductOrder.status.in_(COUNTED_PRODUCT_STATUSES), ProductOrderItem.product_id.is_not(None))
    rated = select(ProductReview.product_id, func.avg(ProductReview.rating), func.count(ProductReview.id)).where(
        ProductReview.is_hidden.is_(False)
    )
    if ids is not None:
        sold = sold.where(ProductOrderItem.product_id.in_(ids))
        rated = rated.where(ProductReview.product_id.in_(ids))
    stats: Stats = {}
    for product_id, units in (await db.execute(sold.group_by(ProductOrderItem.product_id))).all():
        stats.setdefault(product_id, {})["sold"] = int(units or 0)
    for product_id, average, count in (await db.execute(rated.group_by(ProductReview.product_id))).all():
        stats.setdefault(product_id, {}).update(rating=round(float(average), 1), reviewCount=int(count))
    return stats


def _public(request: Request, row: Product, stats: Stats | None = None) -> dict[str, Any]:
    """What any visitor sees. Commission is deliberately left out."""
    mine = (stats or {}).get(row.id, {})
    return {
        "sold": mine.get("sold", 0),
        "rating": mine.get("rating", 0),
        "reviewCount": mine.get("reviewCount", 0),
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
        "images": [_image(request, value) for value in row.images or []],
        "videos": [{"key": value, "url": value} for value in row.videos or []],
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
    row.description = clean_html(body.description)
    row.return_policy = clean_html(body.returnPolicy)
    row.price = body.price
    row.delivery_fee = body.deliveryFee
    row.stock = body.stock
    row.commission_type = body.commissionType
    row.commission_value = body.commissionValue
    row.images = list(body.images)
    row.videos = list(body.videos)
    row.is_active = body.isActive


def _remove_files(names: set[str]) -> None:
    """Delete uploaded photos no longer used. Links are left alone."""
    for name in names:
        if IMAGE_NAME.match(name):
            (_folder() / name).unlink(missing_ok=True)


@router.get("/products")
async def public_products(request: Request, db: AsyncSession = Depends(get_db)):
    query = select(Product).where(Product.is_active.is_(True)).order_by(Product.created_at.desc())
    rows = (await db.scalars(query)).all()
    stats = await product_stats(db)
    return [_public(request, row, stats) for row in rows]


@router.get("/products/{slug}")
async def public_product(slug: str, request: Request, db: AsyncSession = Depends(get_db)):
    row = await db.scalar(select(Product).where(Product.slug == slug, Product.is_active.is_(True)))
    if row is None:
        raise NotFoundError("Product not found.")
    return _public(request, row, await product_stats(db, [row.id]))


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
    dropped = set(row.images or []) - set(body.images)
    await _apply(db, row, body)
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


# ---------- Shop return policy: one page for the whole shop, written in the admin editor ----------

RETURN_POLICY_KEY = "shop_return_policy"


class ReturnPolicyIn(BaseModel):
    html: Annotated[str, _text(50000)] = ""


async def _return_policy(db: AsyncSession) -> dict[str, Any]:
    row = await db.scalar(select(Setting).where(Setting.key == RETURN_POLICY_KEY))
    html = row.value.get("html", "") if row is not None and isinstance(row.value, dict) else ""
    return {"html": html, "updatedAt": row.updated_at.isoformat() if row is not None and html else None}


@router.get("/shop-return-policy")
async def public_return_policy(db: AsyncSession = Depends(get_db)):
    return await _return_policy(db)


@router.get("/admin/shop-return-policy")
async def admin_return_policy(admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    return await _return_policy(db)


@router.put("/admin/shop-return-policy")
async def save_return_policy(
    body: ReturnPolicyIn, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    row = await setting_service.set_value(db, RETURN_POLICY_KEY, {"html": clean_html(body.html)})
    await audit_service.record(db, admin.id, "shop_return_policy.updated", "Setting", row.id)
    await db.commit()
    return await _return_policy(db)
