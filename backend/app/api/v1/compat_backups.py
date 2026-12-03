"""Backup download for super administrators."""

import asyncio
import shutil
from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.background import BackgroundTask

from app.api.deps import require_super_admin
from app.core.errors import ConflictError, ForbiddenError
from app.core.rate_limit import rate_limiter
from app.core.security import verify_password
from app.db.session import get_db
from app.models.user import User
from app.services import audit_service, backup_service

router = APIRouter(prefix="/compat/admin", tags=["frontend-compat"])

# One at a time: each run reads the whole database.
_running = asyncio.Lock()


class BackupIn(BaseModel):
    password: str = Field(min_length=1, max_length=128)


@router.post("/backups")
async def download_backup(
    body: BackupIn,
    admin: User = Depends(require_super_admin),
    db: AsyncSession = Depends(get_db),
):
    # The file holds every member's data, so a borrowed session is not enough.
    await rate_limiter.check(f"backup:{admin.id}", 10, 900)
    if not verify_password(body.password, admin.password_hash):
        # 403 rather than 401, which the app would treat as an expired session.
        raise ForbiddenError("That password is not correct.")
    if _running.locked():
        raise ConflictError("A backup is already being prepared.")
    async with _running:
        archive, folder = await backup_service.build_archive()
    size = archive.stat().st_size
    await audit_service.record(db, admin.id, "backup.downloaded", "Backup", None, {"bytes": size})
    await db.commit()
    name = f"skilltree-backup-{datetime.now(UTC):%Y%m%d-%H%M%S}.tar.gz"
    return FileResponse(
        archive,
        media_type="application/gzip",
        filename=name,
        headers={"Cache-Control": "no-store"},
        background=BackgroundTask(shutil.rmtree, folder, ignore_errors=True),
    )
