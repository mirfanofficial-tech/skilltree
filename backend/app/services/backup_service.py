"""One-off backup archives: the database plus uploaded files.

Nothing is kept on the server. The archive is built in a temporary folder,
sent to the administrator and removed.
"""

import asyncio
import os
import shutil
import tarfile
import tempfile
from pathlib import Path

from sqlalchemy.engine import make_url

from app.core.config import settings
from app.core.errors import AppError
from app.core.logging import logger


class BackupError(AppError):
    status_code = 500
    code = "backup_failed"
    message = "The backup could not be created."


async def dump_database(target: Path) -> None:
    url = make_url(settings.DATABASE_URL)
    if not url.drivername.startswith("postgresql"):
        raise BackupError("Backups are available only with a PostgreSQL database.")
    try:
        process = await asyncio.create_subprocess_exec(
            "pg_dump",
            "--clean",
            "--if-exists",
            "--no-owner",
            f"--file={target}",
            f"--host={url.host}",
            f"--port={url.port or 5432}",
            f"--username={url.username}",
            str(url.database),
            # The password goes through the environment so it never shows in a process list.
            env={**os.environ, "PGPASSWORD": url.password or ""},
            stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.PIPE,
        )
    except FileNotFoundError as exc:
        raise BackupError("The backup tool is not installed on this server.") from exc
    _, errors = await asyncio.wait_for(process.communicate(), timeout=240)
    if process.returncode != 0:
        logger.error("pg_dump failed", extra={"detail": errors.decode(errors="replace")[:500]})
        raise BackupError()
    _drop_unknown_settings(target)


def _drop_unknown_settings(target: Path) -> None:
    """A newer pg_dump writes a setting that PostgreSQL 16 refuses on restore."""
    cleaned = target.with_suffix(".clean")
    with target.open("rb") as source, cleaned.open("wb") as output:
        for line in source:
            if not line.startswith(b"SET transaction_timeout"):
                output.write(line)
    cleaned.replace(target)


def _pack(archive: Path, database: Path) -> None:
    with tarfile.open(archive, "w:gz") as tar:
        tar.add(database, arcname="database.sql")
        uploads = Path(settings.UPLOAD_DIR)
        if uploads.is_dir():
            tar.add(uploads, arcname="uploads")


async def build_archive() -> tuple[Path, Path]:
    """Return the archive and the temporary folder the caller must remove."""
    folder = Path(tempfile.mkdtemp(prefix="backup-"))
    try:
        database = folder / "database.sql"
        await dump_database(database)
        archive = folder / "backup.tar.gz"
        await asyncio.to_thread(_pack, archive, database)
        database.unlink()
    except BaseException:
        shutil.rmtree(folder, ignore_errors=True)
        raise
    return archive, folder
