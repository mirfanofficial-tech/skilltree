"""Reviews, team members, FAQs and community links: public reads and admin management.

Served under ``/compat`` with the camelCase shapes the React app expects.
"""

import re
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Request, status
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.core.errors import NotFoundError
from app.db.session import get_db
from app.models.content import CommunityLink, Faq, Review, TeamMember
from app.models.user import User
from app.services import audit_service

router = APIRouter(prefix="/compat", tags=["frontend-compat"])


UPLOAD_NAME = re.compile(r"^[0-9a-f]{32}\.(jpg|png|webp)$")


def _image_url(request: Request, value: str) -> str:
    """The address of a link or uploaded picture; empty when there is none."""
    if not value:
        return ""
    if value.startswith("https://"):
        return value
    return f"{str(request.base_url).rstrip('/')}/api/v1/compat/course-images/{value}"


def _text(max_length: int, min_length: int = 1) -> Any:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


class ContentIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    sortOrder: int = Field(0, ge=0, le=100_000)
    isActive: bool = True


class ReviewIn(ContentIn):
    name: Annotated[str, _text(120)]
    detail: Annotated[str, _text(160, 0)] = ""
    quote: Annotated[str, _text(2000, 0)] = ""
    rating: int = Field(5, ge=1, le=5)
    videoUrl: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500, pattern=r"^$|^https?://\S+$")] = ""

    @model_validator(mode="after")
    def something_to_show(self) -> "ReviewIn":
        if not self.quote and not self.videoUrl:
            raise ValueError("Add the written review or a video link.")
        return self


class TeamMemberIn(ContentIn):
    name: Annotated[str, _text(120)]
    role: Annotated[str, _text(120)]
    bio: Annotated[str, _text(2000, 0)] = ""
    tags: list[Annotated[str, _text(40)]] = Field(default_factory=list, max_length=10)
    # An https link, or the name of a picture uploaded through the course image upload.
    photoKey: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""

    @model_validator(mode="after")
    def photo_is_a_link_or_upload(self) -> "TeamMemberIn":
        if self.photoKey and not (UPLOAD_NAME.match(self.photoKey) or re.match(r"^https://\S+$", self.photoKey)):
            raise ValueError("The picture must be an https link or an uploaded image.")
        return self


class FaqIn(ContentIn):
    question: Annotated[str, _text(300)]
    answer: Annotated[str, _text(4000)]


class CommunityLinkIn(ContentIn):
    platform: Literal["whatsapp", "youtube", "tiktok", "instagram", "facebook"]
    label: Annotated[str, _text(80)]
    # Blank until the channel exists; otherwise only web addresses are accepted.
    url: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500, pattern=r"^$|^https?://\S+$")] = ""


def _register(path: str, model: Any, schema: type[ContentIn], fields: tuple[str, ...], label: str) -> None:
    """Add the public list and admin CRUD routes for one content type."""

    def out(row: Any, request: Request) -> dict[str, Any]:
        data = {name: getattr(row, name) for name in fields}
        if "photoKey" in fields:
            data["photo"] = _image_url(request, data["photoKey"])
        return {"id": str(row.id), **data, "sortOrder": row.sort_order, "isActive": row.is_active}

    def apply(row: Any, body: ContentIn) -> None:
        for name in fields:
            setattr(row, name, getattr(body, name))
        row.sort_order = body.sortOrder
        row.is_active = body.isActive

    async def rows(db: AsyncSession, request: Request, active_only: bool) -> list[dict[str, Any]]:
        query = select(model).order_by(model.sort_order.asc(), model.created_at.asc())
        if active_only:
            query = query.where(model.is_active.is_(True))
        return [out(row, request) for row in (await db.scalars(query)).all()]

    async def find(db: AsyncSession, item_id: str) -> Any:
        try:
            row = await db.get(model, UUID(item_id))
        except ValueError:
            row = None
        if row is None:
            raise NotFoundError(f"{label} not found.")
        return row

    async def public_list(request: Request, db: AsyncSession = Depends(get_db)):
        return await rows(db, request, active_only=True)

    async def admin_list(request: Request, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
        return await rows(db, request, active_only=False)

    async def create(
        body: schema,  # type: ignore[valid-type]
        request: Request,
        admin: User = Depends(require_admin),
        db: AsyncSession = Depends(get_db),
    ):
        row = model()
        apply(row, body)
        db.add(row)
        await db.flush()
        await audit_service.record(db, admin.id, f"{path}.created", model.__name__, row.id)
        await db.commit()
        return out(row, request)

    async def update(
        item_id: str,
        body: schema,  # type: ignore[valid-type]
        request: Request,
        admin: User = Depends(require_admin),
        db: AsyncSession = Depends(get_db),
    ):
        row = await find(db, item_id)
        apply(row, body)
        await audit_service.record(db, admin.id, f"{path}.updated", model.__name__, row.id)
        await db.commit()
        return out(row, request)

    async def delete(item_id: str, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
        row = await find(db, item_id)
        await db.delete(row)
        await audit_service.record(db, admin.id, f"{path}.deleted", model.__name__, row.id)
        await db.commit()
        return {"deleted": True}

    router.add_api_route(f"/{path}", public_list, methods=["GET"], name=f"{path}_public")
    router.add_api_route(f"/admin/{path}", admin_list, methods=["GET"], name=f"{path}_list")
    router.add_api_route(
        f"/admin/{path}", create, methods=["POST"], status_code=status.HTTP_201_CREATED, name=f"{path}_create"
    )
    router.add_api_route(f"/admin/{path}/{{item_id}}", update, methods=["PUT"], name=f"{path}_update")
    router.add_api_route(f"/admin/{path}/{{item_id}}", delete, methods=["DELETE"], name=f"{path}_delete")


_register("reviews", Review, ReviewIn, ("name", "detail", "quote", "rating", "videoUrl"), "Review")
_register("team", TeamMember, TeamMemberIn, ("name", "role", "bio", "tags", "photoKey"), "Team member")
_register("faqs", Faq, FaqIn, ("question", "answer"), "FAQ")
_register("community", CommunityLink, CommunityLinkIn, ("platform", "label", "url"), "Community link")
