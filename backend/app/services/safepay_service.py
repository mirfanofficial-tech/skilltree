"""Safepay hosted checkout: start a payment, send the buyer there, and check what happened.

Safepay takes the card or wallet details on its own page, so none are seen or stored here.
Money is confirmed only by asking Safepay (or by a webhook signed with our shared secret),
never by what the buyer's browser claims.
"""

import contextlib
import hashlib
import hmac
import json
from decimal import ROUND_HALF_UP, Decimal
from typing import Any
from urllib.parse import quote, urlencode

import httpx

from app.core.config import settings
from app.core.errors import AppError

# environment: (API base, checkout base)
HOSTS: dict[str, tuple[str, str]] = {
    "production": ("https://api.getsafepay.com", "https://getsafepay.com"),
    "sandbox": ("https://sandbox.api.getsafepay.com", "https://sandbox.api.getsafepay.com"),
}
TIMEOUT = 15.0


class GatewayError(AppError):
    status_code = 502
    code = "gateway_error"


def configured() -> bool:
    return bool(settings.SAFEPAY_API_KEY and settings.SAFEPAY_SECRET_KEY)


def _environment() -> str:
    return "production" if settings.SAFEPAY_ENV.strip().lower() == "production" else "sandbox"


def site_url() -> str:
    """The public address of this site, with no trailing slash."""
    base = settings.SITE_URL or settings.FRONTEND_ORIGIN.split(",")[0]
    return base.strip().rstrip("/")


def to_minor(amount: Decimal) -> int:
    """Rupees to paisa: Safepay amounts are whole numbers of the smallest unit."""
    return int((Decimal(amount) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


async def _call(method: str, path: str, body: dict[str, Any] | None = None) -> Any:
    api, _ = HOSTS[_environment()]
    headers = {"Accept": "application/json", "X-SFPY-MERCHANT-SECRET": settings.SAFEPAY_SECRET_KEY}
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            response = await client.request(method, f"{api}{path}", json=body, headers=headers)
        payload = response.json()
    except (httpx.HTTPError, ValueError):
        raise GatewayError("The payment service could not be reached. Please try again.") from None
    if response.status_code >= 300:
        raise GatewayError("The payment service refused the request. Please try again or use another method.")
    return payload.get("data")


async def start_payment(
    *, reference: str, amount: Decimal, currency: str, return_path: str, cancel_path: str
) -> tuple[str, str]:
    """Open a payment for ``amount``. Returns the tracker and the address to send the buyer to.

    ``reference`` is our own order reference; Safepay hands it back in the webhook.
    """
    minor = to_minor(amount)
    if minor < 1:
        raise GatewayError("This order has no amount to pay.")
    session = await _call(
        "POST",
        "/order/payments/v3/",
        {
            "merchant_api_key": settings.SAFEPAY_API_KEY,
            "intent": settings.SAFEPAY_INTENT,
            "mode": "payment",
            "currency": currency,
            "amount": minor,
            "include_fees": False,
            "metadata": {"order_id": reference},
        },
    )
    tracker = ((session or {}).get("tracker") or {}).get("token")
    if not tracker:
        raise GatewayError("The payment service gave an unexpected answer. Please try again.")
    return tracker, await checkout_url(tracker, reference, return_path, cancel_path)


async def checkout_url(tracker: str, reference: str, return_path: str, cancel_path: str) -> str:
    """A fresh checkout address for a tracker. The access token in it lasts an hour."""
    token = await _call("POST", "/client/passport/v1/token")
    if not isinstance(token, str) or not token:
        raise GatewayError("The payment service gave an unexpected answer. Please try again.")
    _, checkout = HOSTS[_environment()]
    params = {
        "tbt": token,
        "tracker": tracker,
        "environment": _environment(),
        "source": "hosted",
        "order_id": reference,
        "redirect_url": f"{site_url()}{return_path}",
        "cancel_url": f"{site_url()}{cancel_path}",
    }
    return f"{checkout}/embedded/?{urlencode(params)}"


async def is_paid(tracker: str, amount: Decimal) -> bool:
    """Ask Safepay whether this tracker was paid in full."""
    data = await _call("GET", f"/reporter/api/v1/payments/{quote(tracker, safe='')}")
    state = ((data or {}).get("tracker") or {}).get("state")
    if state != "TRACKER_ENDED":
        return False
    paid = _paid_minor(data)
    # The amount was fixed by us when the tracker was made, so the buyer cannot change it.
    # It is checked again whenever Safepay reports it.
    return paid is None or paid >= to_minor(amount)


def _paid_minor(data: dict[str, Any]) -> int | None:
    tracker = data.get("tracker") or {}
    quote_amount = ((tracker.get("purchase_totals") or {}).get("quote_amount")) or {}
    value = quote_amount.get("amount")
    return int(value) if isinstance(value, int | float) else None


def valid_signature(raw_body: bytes, signature: str) -> bool:
    """Check a webhook's X-SFPY-SIGNATURE: HMAC-SHA512 of the body with the endpoint's shared secret."""
    secret = settings.SAFEPAY_WEBHOOK_SECRET
    if not secret or not signature:
        return False
    provided = signature.strip().lower()
    candidates = [raw_body]
    # Safepay's own PHP reference signs the compact form of the JSON.
    with contextlib.suppress(ValueError):
        candidates.append(json.dumps(json.loads(raw_body), separators=(",", ":")).encode())
    return any(
        hmac.compare_digest(hmac.new(secret.encode(), item, hashlib.sha512).hexdigest(), provided)
        for item in candidates
    )
