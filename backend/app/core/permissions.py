"""What each admin role may do.

A super administrator may do everything. Other administrators get only the
permissions of the role assigned to them, written ``section.view`` or
``section.manage``. Anything not mapped here is reserved for super admins, so a
new admin route is closed until it is deliberately opened.
"""

from __future__ import annotations

from collections.abc import Iterable

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.admin_role import AdminRole
from app.models.user import User, UserRole

VIEW_ONLY = ("view",)
VIEW_MANAGE = ("view", "manage")

SECTIONS: dict[str, tuple[str, ...]] = {
    "overview": VIEW_ONLY,
    "packages": VIEW_MANAGE,
    "courses": VIEW_MANAGE,
    "users": VIEW_MANAGE,
    "orders": VIEW_MANAGE,
    "affiliates": VIEW_MANAGE,
    "ranks": VIEW_MANAGE,
    "payouts": VIEW_MANAGE,
    "kyc": VIEW_MANAGE,
    "content": VIEW_MANAGE,
    "products": VIEW_MANAGE,
    "product_orders": VIEW_MANAGE,
    "leads": VIEW_MANAGE,
    "settings": VIEW_MANAGE,
    "audit": VIEW_ONLY,
}

ALL_PERMISSIONS: tuple[str, ...] = tuple(
    f"{section}.{action}" for section, actions in SECTIONS.items() for action in actions
)

# First path segment after /admin/ to the section that guards it.
PATH_SECTIONS: dict[str, str] = {
    "dashboard": "overview",
    "reports": "overview",
    "packages": "packages",
    "discounts": "packages",
    "courses": "courses",
    "lessons": "courses",
    "course-images": "courses",
    "users": "users",
    "orders": "orders",
    "affiliates": "affiliates",
    "commissions": "affiliates",
    "ranks": "ranks",
    "payouts": "payouts",
    "kyc": "kyc",
    "products": "products",
    "product-images": "products",
    "product-categories": "products",
    "product-reviews": "products",
    "shop-return-policy": "products",
    "product-orders": "product_orders",
    "shop-reports": "overview",
    "reviews": "content",
    "team": "content",
    "faqs": "content",
    "community": "content",
    "leads": "leads",
    "settings": "settings",
    "audit-logs": "audit",
}

# Lists that another section's screens need in order to work.
ALSO_READABLE: dict[str, str] = {"courses": "packages.view", "users": "orders.view"}


def normalise(permissions: Iterable[str]) -> list[str]:
    """Known permissions only, with ``view`` added wherever ``manage`` is granted."""
    wanted = set(permissions)
    wanted |= {f"{item.split('.')[0]}.view" for item in wanted if item.endswith(".manage")}
    return [item for item in ALL_PERMISSIONS if item in wanted]


def required_for(method: str, path: str) -> set[str]:
    """Permissions that satisfy a request; empty means super administrators only."""
    _, found, rest = path.partition("/admin/")
    segment = rest.split("/", 1)[0] if found else ""
    section = PATH_SECTIONS.get(segment)
    if section is None:
        return set()
    if method.upper() in ("GET", "HEAD"):
        allowed = {f"{section}.view"}
        if segment in ALSO_READABLE:
            allowed.add(ALSO_READABLE[segment])
        return allowed
    action = "manage" if "manage" in SECTIONS[section] else None
    return {f"{section}.{action}"} if action else set()


async def permissions_of(db: AsyncSession, user: User) -> list[str]:
    if user.role != UserRole.ADMIN:
        return []
    if user.is_super_admin:
        return list(ALL_PERMISSIONS)
    role = await db.get(AdminRole, user.admin_role_id) if user.admin_role_id else None
    return normalise(role.permissions) if role else []


async def has_permission(db: AsyncSession, user: User, permission: str) -> bool:
    return permission in await permissions_of(db, user)
