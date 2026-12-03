import base64
import hashlib
import hmac
import time
from urllib.parse import quote

from app.core.config import settings


def _sign(raw: bytes) -> str:
    return hmac.new(settings.SECRET_KEY.encode("utf-8"), raw, hashlib.sha256).hexdigest()


def create_signed_url(resource: str, expires_in: int = 900) -> str:
    """Create a time-limited URL for a private file or video resource."""
    expires_at = int(time.time()) + expires_in
    raw = f"{resource}|{expires_at}".encode()
    token = base64.urlsafe_b64encode(raw + b"|" + _sign(raw).encode("ascii")).decode("ascii").rstrip("=")
    return f"/api/v1/files/{quote(token)}"


def verify_signed_token(token: str) -> str:
    try:
        padded = token + "=" * (-len(token) % 4)
        decoded = base64.urlsafe_b64decode(padded.encode("ascii"))
        resource, expires_at, signature = decoded.rsplit(b"|", 2)
        raw = resource + b"|" + expires_at
        if not hmac.compare_digest(signature.decode("ascii"), _sign(raw)):
            raise ValueError("bad signature")
        if int(expires_at) < int(time.time()):
            raise ValueError("expired")
        return resource.decode("utf-8")
    except Exception as exc:
        from app.core.errors import ForbiddenError

        raise ForbiddenError("This link is invalid or has expired.") from exc
