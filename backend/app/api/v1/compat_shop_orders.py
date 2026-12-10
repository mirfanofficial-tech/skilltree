"""Product orders: placing and tracking them without an account, and the admin order desk.

Served under ``/compat`` with the camelCase shapes the React app expects.
"""

import base64
import hashlib
import re
import secrets
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from mimetypes import guess_type
from pathlib import Path
from typing import Annotated, Any, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Query, Request, status
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin, require_captcha
from app.api.v1.compat import client_ip, frontend_settings
from app.api.v1.compat_products import read_image
from app.core.config import settings
from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.core.rate_limit import rate_limiter
from app.db.session import get_db
from app.models.affiliate import Affiliate, AffiliateStatus
from app.models.payment import Payment
from app.models.product import Product
from app.models.product_order import ProductOrder
from app.models.user import User
from app.services import audit_service, commission_service, rank_service

router = APIRouter(prefix="/compat", tags=["frontend-compat"])

MAX_RECEIPT_BYTES = 3 * 1024 * 1024
STATUSES = ("pending", "confirmed", "shipped", "delivered", "rejected", "cancelled", "returned")
# action: the statuses it may start from, and the one it leads to.
ACTIONS: dict[str, tuple[tuple[str, ...], str]] = {
    "confirm": (("pending",), "confirmed"),
    "reject": (("pending",), "rejected"),
    "ship": (("confirmed",), "shipped"),
    "deliver": (("shipped",), "delivered"),
    "cancel": (("confirmed",), "cancelled"),
    "return": (("shipped", "delivered"), "returned"),
}


def _text(max_length: int, min_length: int = 0) -> Any:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


class OrderIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    productId: UUID
    quantity: int = Field(ge=1, le=50)
    name: Annotated[str, _text(120, 2)]
    phone: Annotated[str, _text(32, 7)]
    email: Annotated[str, StringConstraints(strip_whitespace=True, max_length=255, pattern=r"^$|^\S+@\S+\.\S+$")] = ""
    address: Annotated[str, _text(500, 8)]
    city: Annotated[str, _text(80, 2)]
    note: Annotated[str, _text(1000)] = ""
    paymentMethod: Annotated[str, _text(30, 1)]
    paymentReference: Annotated[str, _text(160, 4)]
    receipt: str = Field(max_length=MAX_RECEIPT_BYTES * 4 // 3 + 100)
    affiliateCode: str | None = Field(None, max_length=40)


class TrackIn(BaseModel):
    orderNumber: Annotated[str, _text(20, 4)]
    phone: Annotated[str, _text(32, 7)]


class ActionIn(BaseModel):
    action: Literal["confirm", "reject", "ship", "deliver", "cancel", "return"]
    note: Annotated[str, _text(500)] = ""
    courier: Annotated[str, _text(80)] = ""
    trackingNumber: Annotated[str, _text(80)] = ""
    restock: bool = True


def _phone_key(value: str) -> str:
    digits = re.sub(r"\D", "", value)
    if len(digits) < 7:
        raise ValidationError("Enter a valid phone number.")
    return digits[-10:]


def _receipts() -> Path:
    return Path(settings.UPLOAD_DIR) / "product-receipts"


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def _tracked(row: ProductOrder) -> dict[str, Any]:
    """What the customer sees. No commission, affiliate or street address."""
    return {
        "number": row.number,
        "status": row.status,
        "statusNote": row.status_note,
        "productName": row.product_name,
        "quantity": row.quantity,
        "deliveryFee": float(row.delivery_fee),
        "total": float(row.total),
        "currency": row.currency,
        "city": row.city,
        "courier": row.courier,
        "trackingNumber": row.tracking_number,
        "createdAt": _iso(row.created_at),
        "confirmedAt": _iso(row.confirmed_at),
        "shippedAt": _iso(row.shipped_at),
        "deliveredAt": _iso(row.delivered_at),
        "closedAt": _iso(row.closed_at),
    }


def _admin(row: ProductOrder, affiliate: tuple[str, str] | None, warnings: list[str]) -> dict[str, Any]:
    return {
        **_tracked(row),
        "id": str(row.id),
        "unitPrice": float(row.unit_price),
        "customerName": row.customer_name,
        "phone": row.phone,
        "email": row.email,
        "address": row.address,
        "note": row.note,
        "paymentMethod": row.payment_method,
        "paymentReference": row.payment_reference,
        "affiliate": {"name": affiliate[0], "code": affiliate[1]} if affiliate else None,
        "commissionAmount": float(row.commission_amount),
        "warnings": warnings,
    }


async def _affiliates(db: AsyncSession, rows: list[ProductOrder]) -> dict[UUID, tuple[str, str]]:
    ids = {row.affiliate_id for row in rows if row.affiliate_id}
    if not ids:
        return {}
    query = (
        select(Affiliate.id, User.full_name, Affiliate.referral_code)
        .join(User, User.id == Affiliate.user_id)
        .where(Affiliate.id.in_(ids))
    )
    return {item_id: (name, code) for item_id, name, code in (await db.execute(query)).all()}


def _same_name(first: str, second: str) -> bool:
    return " ".join(first.split()).casefold() == " ".join(second.split()).casefold()


async def _admin_rows(db: AsyncSession, rows: list[ProductOrder]) -> list[dict[str, Any]]:
    """Orders for the desk, each with anything worth checking before money is accepted."""
    if not rows:
        return []
    names = await _affiliates(db, rows)
    related = (
        await db.execute(
            select(
                ProductOrder.id,
                ProductOrder.number,
                ProductOrder.status,
                ProductOrder.phone_key,
                ProductOrder.receipt_hash,
                ProductOrder.created_at,
            )
            .where(
                or_(
                    ProductOrder.phone_key.in_({row.phone_key for row in rows}),
                    ProductOrder.receipt_hash.in_({row.receipt_hash for row in rows if row.receipt_hash}),
                )
            )
            .order_by(ProductOrder.created_at)
        )
    ).all()

    result = []
    for row in rows:
        affiliate = names.get(row.affiliate_id)
        others = [item for item in related if item.id != row.id]
        same_phone = [item for item in others if item.phone_key == row.phone_key]
        warnings = []

        copies = [item for item in others if row.receipt_hash and item.receipt_hash == row.receipt_hash]
        if copies:
            listed = ", ".join(f"{item.number} ({item.status})" for item in copies[:5])
            warnings.append(f"The same receipt image was sent with {listed}.")
        close = [item for item in same_phone if abs(item.created_at - row.created_at) <= timedelta(hours=24)]
        if len(close) >= 2:
            warnings.append(f"{len(close) + 1} orders from this phone number within 24 hours.")
        failed = sum(item.status in ("rejected", "returned") for item in same_phone)
        if failed:
            warnings.append(f"Other orders from this phone number that were rejected or returned: {failed}.")
        if row.self_referral:
            warnings.append("The buyer used their own referral link, so no commission was given.")
        elif affiliate and _same_name(affiliate[0], row.customer_name):
            warnings.append("The customer has the same name as the affiliate. Check this is not a self-order.")

        result.append(_admin(row, affiliate, warnings))
    return result


async def _find(db: AsyncSession, order_id: str, *, lock: bool = False) -> ProductOrder:
    try:
        query = select(ProductOrder).where(ProductOrder.id == UUID(order_id))
    except ValueError:
        raise NotFoundError("Order not found.") from None
    row = await db.scalar(query.with_for_update() if lock else query)
    if row is None:
        raise NotFoundError("Order not found.")
    return row


async def _locked_product(db: AsyncSession, product_id: UUID | None) -> Product | None:
    if product_id is None:
        return None
    return await db.scalar(select(Product).where(Product.id == product_id).with_for_update())


async def _referrer(db: AsyncSession, code: str | None, phone_key: str, email: str) -> tuple[Affiliate | None, bool]:
    """The affiliate to credit, and whether the buyer used their own link.

    An unknown code never blocks a sale.
    """
    if not code:
        return None, False
    found = (
        await db.execute(
            select(Affiliate, User.phone, User.email)
            .join(User, User.id == Affiliate.user_id)
            .where(
                Affiliate.referral_code == code.strip().upper(),
                Affiliate.status == AffiliateStatus.ACTIVE,
                User.is_active.is_(True),
            )
        )
    ).first()
    if found is None:
        return None, False
    affiliate, own_phone, own_email = found
    # No commission for buying through your own link.
    own_key = re.sub(r"\D", "", own_phone or "")[-10:]
    if own_key == phone_key or (email and email.lower() == own_email.lower()):
        return None, True
    return affiliate, False


async def _number(db: AsyncSession) -> str:
    # Random rather than counting up, so one number does not reveal the next.
    alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
    while True:
        number = "ST-" + "".join(secrets.choice(alphabet) for _ in range(8))
        if not await db.scalar(select(ProductOrder.id).where(ProductOrder.number == number)):
            return number


@router.post("/shop-orders", status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_captcha)])
async def place_order(body: OrderIn, request: Request, db: AsyncSession = Depends(get_db)):
    phone_key = _phone_key(body.phone)
    await rate_limiter.check(f"shop-order:ip:{client_ip(request)}", 30, 3600)

    product = await db.get(Product, body.productId)
    if product is None or not product.is_active:
        raise NotFoundError("This product is no longer on sale.")
    if body.quantity > product.stock:
        raise ConflictError(f"Only {product.stock} left in stock." if product.stock else "This product is out of stock.")

    platform = await frontend_settings(db)
    if not any(item["id"] == body.paymentMethod and item["enabled"] for item in platform["paymentMethods"]):
        raise ValidationError("This payment method is not available.")

    # One payment can pay for one thing only.
    used = await db.scalar(
        select(ProductOrder.id).where(
            ProductOrder.payment_reference == body.paymentReference, ProductOrder.status != "rejected"
        )
    ) or await db.scalar(select(Payment.id).where(Payment.gateway_ref == body.paymentReference))
    if used:
        raise ConflictError("This payment reference has already been submitted.")

    content, suffix = read_image(body.receipt, MAX_RECEIPT_BYTES, "Upload an image of your payment receipt.")
    # Counted only now, so correcting a mistake on the form never locks a customer out.
    await rate_limiter.check(f"shop-order:phone:{phone_key}", 5, 3600)
    affiliate, self_referral = await _referrer(db, body.affiliateCode, phone_key, body.email)
    goods = product.price * body.quantity
    commission = commission_service.product_commission(product, body.quantity) if affiliate else Decimal("0.00")

    receipt_file = f"{uuid4().hex}.{suffix}"
    row = ProductOrder(
        number=await _number(db),
        product_id=product.id,
        product_name=product.name,
        unit_price=product.price,
        quantity=body.quantity,
        delivery_fee=product.delivery_fee,
        total=goods + product.delivery_fee,
        currency=platform["currency"],
        customer_name=body.name,
        phone=body.phone,
        phone_key=phone_key,
        email=body.email,
        address=body.address,
        city=body.city,
        note=body.note,
        payment_method=body.paymentMethod,
        payment_reference=body.paymentReference,
        receipt_file=receipt_file,
        receipt_hash=hashlib.sha256(content).hexdigest(),
        self_referral=self_referral,
        affiliate_id=affiliate.id if affiliate else None,
        commission_amount=commission,
    )
    _receipts().mkdir(parents=True, exist_ok=True)
    (_receipts() / receipt_file).write_bytes(content)
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return _tracked(row)


@router.post("/shop-orders/track")
async def track_order(body: TrackIn, request: Request, db: AsyncSession = Depends(get_db)):
    await rate_limiter.check(f"shop-track:ip:{client_ip(request)}", 20, 600)
    row = await db.scalar(
        select(ProductOrder).where(
            ProductOrder.number == body.orderNumber.upper(), ProductOrder.phone_key == _phone_key(body.phone)
        )
    )
    # One message for either mistake, so order numbers cannot be probed.
    if row is None:
        raise NotFoundError("No order matches that number and phone.")
    return _tracked(row)


@router.get("/admin/product-orders")
async def admin_orders(
    status_filter: str = Query("", alias="status"),
    search: str = Query("", max_length=80),
    page: int = Query(1, ge=1),
    pageSize: int = Query(20, ge=1, le=100),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    conditions = []
    if status_filter in STATUSES:
        conditions.append(ProductOrder.status == status_filter)
    if search.strip():
        words = search.strip()
        matches = [
            ProductOrder.number.ilike(f"%{words}%"),
            ProductOrder.customer_name.ilike(f"%{words}%"),
            ProductOrder.phone.ilike(f"%{words}%"),
        ]
        digits = re.sub(r"\D", "", words)
        if len(digits) >= 7:
            matches.append(ProductOrder.phone_key.like(f"%{digits[-10:]}%"))
        conditions.append(or_(*matches))

    total = await db.scalar(select(func.count(ProductOrder.id)).where(*conditions))
    rows = list(
        (
            await db.scalars(
                select(ProductOrder)
                .where(*conditions)
                .order_by(ProductOrder.created_at.desc())
                .offset((page - 1) * pageSize)
                .limit(pageSize)
            )
        ).all()
    )
    counts = await db.execute(select(ProductOrder.status, func.count(ProductOrder.id)).group_by(ProductOrder.status))
    return {
        "items": await _admin_rows(db, rows),
        "total": total or 0,
        "page": page,
        "pageSize": pageSize,
        "counts": dict(counts.all()),
    }


@router.get("/admin/product-orders/{order_id}")
async def admin_order(order_id: str, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    return (await _admin_rows(db, [await _find(db, order_id)]))[0]


@router.get("/admin/product-orders/{order_id}/receipt")
async def admin_receipt(order_id: str, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    row = await _find(db, order_id)
    path = _receipts() / row.receipt_file
    if not path.is_file():
        raise NotFoundError("The receipt file is missing.")
    mime = guess_type(path.name)[0] or "image/jpeg"
    return {"image": f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"}


@router.post("/admin/product-orders/{order_id}/status")
async def change_status(
    order_id: str,
    body: ActionIn,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    row = await _find(db, order_id, lock=True)
    allowed, new_status = ACTIONS[body.action]
    if row.status not in allowed:
        raise ConflictError(f"An order that is {row.status} cannot be changed that way.")
    if body.action in ("reject", "cancel", "return") and not body.note:
        raise ValidationError("Give the reason; the customer will see it.")

    now = datetime.now(UTC)
    if body.action == "confirm":
        product = await _locked_product(db, row.product_id)
        if product is None:
            raise ConflictError("This product has been deleted. Reject the order and refund the customer.")
        if product.stock < row.quantity:
            raise ConflictError(f"Only {product.stock} in stock. Add stock or reject the order.")
        product.stock -= row.quantity
        row.confirmed_at = now
    elif body.action == "ship":
        row.shipped_at = now
        row.courier = body.courier
        row.tracking_number = body.trackingNumber
    elif body.action == "deliver":
        row.delivered_at = now
    else:
        row.closed_at = now
        row.status_note = body.note
        # Cancelled goods never left; returned ones come back unless damaged.
        if body.action == "cancel" or (body.action == "return" and body.restock):
            product = await _locked_product(db, row.product_id)
            if product is not None:
                product.stock += row.quantity

    row.status = new_status
    await db.flush()
    if body.action == "confirm":
        await commission_service.create_for_product_order(db, row)
    elif body.action == "deliver":
        await commission_service.product_order_delivered(db, row)
    elif body.action in ("cancel", "return"):
        await commission_service.reverse_for_product_order(db, row.id)
    if row.affiliate_id is not None and body.action in ("confirm", "cancel", "return"):
        await rank_service.recalculate_for_affiliate(db, row.affiliate_id)
    await audit_service.record(
        db, admin.id, f"product_orders.{body.action}", "ProductOrder", row.id, {"number": row.number}
    )
    await db.commit()
    await db.refresh(row)
    return (await _admin_rows(db, [row]))[0]
