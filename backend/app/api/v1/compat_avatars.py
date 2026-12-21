"""Profile pictures: a signed-in person uploads a photo of themselves."""

from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.v1.compat import COURSE_IMAGE_NAME, frontend_user
from app.api.v1.compat_products import ImageIn, read_image
from app.core.config import settings
from app.core.errors import NotFoundError
from app.db.session import get_db
from app.models.user import User

router = APIRouter(prefix="/compat", tags=["frontend-compat"])

MAX_AVATAR_BYTES = 1024 * 1024


def _folder() -> Path:
    return Path(settings.UPLOAD_DIR) / "avatars"


@router.get("/avatars/{name}")
async def avatar(name: str):
    path = _folder() / name
    if not COURSE_IMAGE_NAME.match(name) or not path.is_file():
        raise NotFoundError("Picture not found.")
    return FileResponse(path, headers={"Cache-Control": "public, max-age=31536000, immutable"})


@router.post("/users/me/avatar")
async def upload_avatar(
    body: ImageIn,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    content, suffix = read_image(body.image, MAX_AVATAR_BYTES, "Choose a JPG, PNG or WebP photo.")
    name = f"{uuid4().hex}.{suffix}"
    _folder().mkdir(parents=True, exist_ok=True)
    (_folder() / name).write_bytes(content)
    # Each upload gets a new name, so the previous file is no longer needed.
    previous = (current_user.avatar_url or "").rsplit("/api/v1/compat/avatars/", 1)
    if len(previous) == 2 and COURSE_IMAGE_NAME.match(previous[1]):
        (_folder() / previous[1]).unlink(missing_ok=True)
    current_user.avatar_url = f"{str(request.base_url).rstrip('/')}/api/v1/compat/avatars/{name}"
    await db.commit()
    return await frontend_user(db, current_user)
