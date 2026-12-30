"""Product reviews: buyers rate what was delivered to them, and the admin can hide a review.

A buyer proves they bought the product with the order number and phone they track it with.

Served under ``/compat`` with the camelCase shapes the React app expects.
"""

import re
from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.api.v1.compat import client_ip
from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.core.rate_limit import rate_limiter
from app.db.session import get_db
from app.models.product import Product
from app.models.product_order import ProductOrder, ProductReview
from app.models.user import User
from app.services import audit_service

router = APIRouter(prefix="/compat", tags=["frontend-compat"])


def _text(max_length: int, min_length: int = 0) -> Any:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


class ReviewIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    orderNumber: Annotated[str, _text(20, 4)]
    phone: Annotated[str, _text(32, 7)]
    productId: UUID
    rating: int = Field(ge=1, le=5)
    comment: Annotated[str, _text(1000)] = ""


class HideIn(BaseModel):
    hidden: bool


class AdminReviewIn(BaseModel):
    """A review the admin writes or corrects by hand; no order is needed."""

    model_config = ConfigDict(extra="ignore")

    productId: UUID
    reviewer: Annotated[str, _text(60, 1)]
    rating: int = Field(ge=1, le=5)
    comment: Annotated[str, _text(1000)] = ""
    isHidden: bool = False
    createdAt: datetime | None = None


def _public(row: ProductReview) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "reviewer": row.reviewer,
        "rating": row.rating,
        "comment": row.comment,
        # Only a review tied to a delivered order is from a verified buyer.
        "verified": row.order_id is not None,
        "createdAt": row.created_at.isoformat(),
    }


def _admin(row: ProductReview) -> dict[str, Any]:
    return {**_public(row), "isHidden": row.is_hidden, "productId": str(row.product_id)}


@router.get("/products/{slug}/reviews")
async def product_reviews(slug: str, db: AsyncSession = Depends(get_db)):
    product = await db.scalar(select(Product).where(Product.slug == slug, Product.is_active.is_(True)))
    if product is None:
        raise NotFoundError("Product not found.")
    rows = await db.scalars(
        select(ProductReview)
        .where(ProductReview.product_id == product.id, ProductReview.is_hidden.is_(False))
        .order_by(ProductReview.created_at.desc())
        .limit(100)
    )
    return [_public(row) for row in rows]


@router.post("/shop-orders/review", status_code=status.HTTP_201_CREATED)
async def add_review(body: ReviewIn, request: Request, db: AsyncSession = Depends(get_db)):
    await rate_limiter.check(f"shop-review:ip:{client_ip(request)}", 20, 3600)
    digits = re.sub(r"\D", "", body.phone)
    if len(digits) < 7:
        raise ValidationError("Enter a valid phone number.")
    order = await db.scalar(
        select(ProductOrder).where(
            ProductOrder.number == body.orderNumber.upper(), ProductOrder.phone_key == digits[-10:]
        )
    )
    if order is None:
        raise NotFoundError("No order matches that number and phone.")
    if order.status != "delivered":
        raise ConflictError("You can review a product once your order has been delivered.")
    if not any(line.product_id == body.productId for line in order.items):
        raise NotFoundError("That product is not in this order.")
    if await db.scalar(
        select(ProductReview.id).where(
            ProductReview.order_id == order.id, ProductReview.product_id == body.productId
        )
    ):
        raise ConflictError("You have already reviewed this product.")

    row = ProductReview(
        product_id=body.productId,
        order_id=order.id,
        reviewer=(order.customer_name.split() or ["Customer"])[0][:60],
        rating=body.rating,
        comment=body.comment,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return _public(row)


@router.get("/admin/product-reviews")
async def admin_reviews(
    page: int = Query(1, ge=1),
    pageSize: int = Query(20, ge=1, le=100),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    query = (
        select(ProductReview, Product.name, ProductOrder.number)
        .join(Product, Product.id == ProductReview.product_id)
        .outerjoin(ProductOrder, ProductOrder.id == ProductReview.order_id)
        .order_by(ProductReview.created_at.desc())
    )
    total = await db.scalar(select(func.count(ProductReview.id))) or 0
    rows = (await db.execute(query.offset((page - 1) * pageSize).limit(pageSize))).all()
    return {
        "items": [
            {**_admin(row), "productName": name, "orderNumber": number or ""}
            for row, name, number in rows
        ],
        "total": total,
        "page": page,
        "pageSize": pageSize,
    }


async def _product_name(db: AsyncSession, product_id: UUID) -> str:
    name = await db.scalar(select(Product.name).where(Product.id == product_id))
    if name is None:
        raise NotFoundError("Product not found.")
    return name


@router.post("/admin/product-reviews", status_code=status.HTTP_201_CREATED)
async def create_review(body: AdminReviewIn, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    name = await _product_name(db, body.productId)
    row = ProductReview(
        product_id=body.productId,
        order_id=None,
        reviewer=body.reviewer,
        rating=body.rating,
        comment=body.comment,
        is_hidden=body.isHidden,
    )
    if body.createdAt is not None:
        row.created_at = body.createdAt
    db.add(row)
    await db.flush()
    await audit_service.record(db, admin.id, "product_reviews.created", "ProductReview", row.id)
    await db.commit()
    await db.refresh(row)
    return {**_admin(row), "productName": name, "orderNumber": ""}


@router.put("/admin/product-reviews/{review_id}")
async def update_review(
    review_id: str, body: AdminReviewIn, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    row = await _find(db, review_id)
    name = await _product_name(db, body.productId)
    if row.order_id is not None and body.productId != row.product_id:
        raise ConflictError("A buyer's review stays on the product they bought.")
    row.product_id = body.productId
    row.reviewer = body.reviewer
    row.rating = body.rating
    row.comment = body.comment
    row.is_hidden = body.isHidden
    if body.createdAt is not None:
        row.created_at = body.createdAt
    await audit_service.record(db, admin.id, "product_reviews.updated", "ProductReview", row.id)
    await db.commit()
    await db.refresh(row)
    number = await db.scalar(select(ProductOrder.number).where(ProductOrder.id == row.order_id)) if row.order_id else ""
    return {**_admin(row), "productName": name, "orderNumber": number or ""}


async def _find(db: AsyncSession, review_id: str) -> ProductReview:
    try:
        row = await db.get(ProductReview, UUID(review_id))
    except ValueError:
        row = None
    if row is None:
        raise NotFoundError("Review not found.")
    return row


@router.post("/admin/product-reviews/{review_id}/hide")
async def hide_review(
    review_id: str, body: HideIn, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    row = await _find(db, review_id)
    row.is_hidden = body.hidden
    await audit_service.record(
        db, admin.id, "product_reviews.hidden" if body.hidden else "product_reviews.shown", "ProductReview", row.id
    )
    await db.commit()
    return {"id": str(row.id), "isHidden": row.is_hidden}


@router.delete("/admin/product-reviews/{review_id}")
async def delete_review(review_id: str, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    row = await _find(db, review_id)
    await db.delete(row)
    await audit_service.record(db, admin.id, "product_reviews.deleted", "ProductReview", row.id)
    await db.commit()
    return {"deleted": True}
