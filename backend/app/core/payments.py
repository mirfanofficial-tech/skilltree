"""Canonical payment-method definitions shared across the API and services.

Buyers pay outside the platform and upload a receipt; the order stays pending
until an admin approves it. ``gateway`` is no longer offered at checkout and is
kept only so that older orders and the signed webhook still read correctly.  Keeping the list here avoids the method names drifting between checkout,
settings, seed data and the admin approval path.
"""

from __future__ import annotations

GATEWAY_METHOD = "gateway"
MANUAL_PAYMENT_METHODS: frozenset[str] = frozenset({"bank_transfer", "jazzcash", "easypaisa"})
PAYMENT_METHODS: frozenset[str] = MANUAL_PAYMENT_METHODS | {GATEWAY_METHOD}

# Checkout order and the order used by the admin settings screen.
DEFAULT_PAYMENT_METHODS: tuple[str, ...] = ("jazzcash", "easypaisa", "bank_transfer")

PAYMENT_METHOD_LABELS: dict[str, str] = {
    "gateway": "Card / instant gateway",
    "jazzcash": "JazzCash",
    "easypaisa": "EasyPaisa",
    "bank_transfer": "Bank account",
}

PAYMENT_METHOD_DESCRIPTIONS: dict[str, str] = {
    "gateway": "Immediate confirmation and instant course access.",
    "jazzcash": "Send to our JazzCash wallet, then submit the transaction ID and screenshot.",
    "easypaisa": "Send to our EasyPaisa wallet, then submit the transaction ID and screenshot.",
    "bank_transfer": "Transfer to our bank account, then upload the deposit slip or screenshot.",
}

# Used to build a harmless fallback gateway reference for manual payments.
MANUAL_REFERENCE_PREFIXES: dict[str, str] = {
    "bank_transfer": "bank",
    "jazzcash": "jc",
    "easypaisa": "ep",
}


def is_manual_payment_method(method: str | None) -> bool:
    return bool(method and method in MANUAL_PAYMENT_METHODS)
