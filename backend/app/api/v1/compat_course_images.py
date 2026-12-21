"""Course thumbnails: a link to an image kept elsewhere, or a file uploaded here."""

from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, Request, status
from fastapi.responses import FileResponse

from app.api.deps import require_admin
from app.api.v1.compat import COURSE_IMAGE_NAME, course_image_url
from app.api.v1.compat_products import MAX_IMAGE_BYTES, ImageIn, read_image
from app.core.config import settings
from app.core.errors import NotFoundError
from app.models.user import User

router = APIRouter(prefix="/compat", tags=["frontend-compat"])


def _folder() -> Path:
    return Path(settings.UPLOAD_DIR) / "courses"


@router.get("/course-images/{name}")
async def course_image(name: str):
    path = _folder() / name
    if not COURSE_IMAGE_NAME.match(name) or not path.is_file():
        raise NotFoundError("Image not found.")
    # A new upload always gets a new name, so browsers may keep this one.
    return FileResponse(path, headers={"Cache-Control": "public, max-age=31536000, immutable"})


@router.post("/admin/course-images", status_code=status.HTTP_201_CREATED)
async def upload_course_image(body: ImageIn, request: Request, admin: User = Depends(require_admin)):
    content, suffix = read_image(body.image, MAX_IMAGE_BYTES, "Choose a JPG, PNG or WebP image.")
    name = f"{uuid4().hex}.{suffix}"
    _folder().mkdir(parents=True, exist_ok=True)
    (_folder() / name).write_bytes(content)
    return {"key": name, "url": course_image_url(request, name)}
