import asyncio
import re
from pathlib import Path
from typing import BinaryIO
from uuid import uuid4

from starlette.datastructures import UploadFile

from app.core.config import settings
from app.core.signed_urls import create_signed_url


def sanitize_key(key: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9/_\.-]", "_", key).lstrip("/")
    if ".." in cleaned:
        raise ValueError("Invalid storage key")
    return cleaned


class StorageService:
    """S3-compatible storage with a local filesystem fallback."""

    def build_key(self, prefix: str, filename: str) -> str:
        suffix = Path(filename or "").suffix.lower()
        return sanitize_key(f"{prefix}/{uuid4().hex}{suffix}")

    async def save(self, file: UploadFile, prefix: str) -> str:
        key = self.build_key(prefix, file.filename or "")
        content = await file.read()
        if settings.STORAGE_BACKEND.lower() == "s3":
            await asyncio.to_thread(self._save_s3, key, content, file.content_type)
        else:
            await asyncio.to_thread(self._save_local, key, content)
        return key

    def _save_local(self, key: str, content: bytes) -> None:
        path = Path(settings.UPLOAD_DIR) / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)

    def _save_s3(self, key: str, content: bytes, content_type: str | None) -> None:
        import boto3

        client = boto3.client(
            "s3",
            endpoint_url=settings.S3_ENDPOINT_URL or None,
            region_name=settings.S3_REGION,
            aws_access_key_id=settings.S3_ACCESS_KEY_ID or None,
            aws_secret_access_key=settings.S3_SECRET_ACCESS_KEY or None,
        )
        client.put_object(
            Bucket=settings.S3_BUCKET,
            Key=key,
            Body=content,
            ContentType=content_type or "application/octet-stream",
        )

    def local_path(self, key: str) -> Path:
        path = Path(settings.UPLOAD_DIR) / sanitize_key(key)
        if not path.is_file():
            from app.core.errors import NotFoundError

            raise NotFoundError("File not found.")
        return path

    def read_local(self, key: str) -> bytes:
        path = Path(settings.UPLOAD_DIR) / sanitize_key(key)
        if not path.is_file():
            from app.core.errors import NotFoundError

            raise NotFoundError("File not found.")
        return path.read_bytes()

    def signed_url(self, key: str, expires_in: int = 900) -> str:
        return create_signed_url(key, expires_in)

    def open_local_stream(self, key: str) -> BinaryIO:
        path = Path(settings.UPLOAD_DIR) / sanitize_key(key)
        if not path.is_file():
            from app.core.errors import NotFoundError

            raise NotFoundError("File not found.")
        return path.open("rb")


storage = StorageService()
