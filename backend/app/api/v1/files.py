import asyncio
from mimetypes import guess_type

from fastapi import APIRouter
from fastapi.responses import FileResponse, RedirectResponse

from app.core.config import settings
from app.core.signed_urls import verify_signed_token
from app.core.storage import storage

router = APIRouter(tags=["files"])


@router.get("/files/{token}")
async def signed_file(token: str):
    key = verify_signed_token(token)
    if settings.STORAGE_BACKEND.lower() == "s3":
        import boto3

        def presign() -> str:
            client = boto3.client(
                "s3",
                endpoint_url=settings.S3_ENDPOINT_URL or None,
                region_name=settings.S3_REGION,
                aws_access_key_id=settings.S3_ACCESS_KEY_ID or None,
                aws_secret_access_key=settings.S3_SECRET_ACCESS_KEY or None,
            )
            return client.generate_presigned_url(
                "get_object", Params={"Bucket": settings.S3_BUCKET, "Key": key}, ExpiresIn=300
            )

        return RedirectResponse(await asyncio.to_thread(presign))
    return FileResponse(storage.local_path(key), media_type=guess_type(key)[0] or "application/octet-stream")
