from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.errors import ForbiddenError, NotFoundError
from app.core.permissions import has_permission
from app.db.session import get_db
from app.models.order import Order
from app.models.user import User
from app.schemas.orders import OrderCreateIn, OrderOut
from app.services import order_service

router = APIRouter(tags=["orders"])


@router.post("/orders", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
async def create_order(
    data: OrderCreateIn,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await order_service.create_order(db, current_user, data)


@router.get("/orders/{order_id}", response_model=OrderOut)
async def get_order(
    order_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await db.get(Order, order_id)
    if order is None:
        raise NotFoundError("Order not found.")
    if order.user_id != current_user.id and not await has_permission(db, current_user, "orders.view"):
        raise ForbiddenError("You cannot view this order.")
    return order
