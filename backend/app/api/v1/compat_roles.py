"""Admin roles and administrator accounts, managed by super administrators only."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_super_admin
from app.api.v1.compat import as_uuid
from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.core.permissions import normalise
from app.core.security import hash_password
from app.db.session import get_db
from app.models.admin_role import AdminRole
from app.models.user import User, UserRole
from app.services import audit_service

router = APIRouter(prefix="/compat/admin", tags=["frontend-compat"])


def _text(min_length: int, max_length: int) -> Any:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


class RoleIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: Annotated[str, _text(2, 80)]
    description: Annotated[str, _text(0, 300)] = ""
    permissions: list[str] = Field(default_factory=list, max_length=100)


class AccessIn(BaseModel):
    roleId: str | None = None
    isSuperAdmin: bool = False


class StaffIn(AccessIn):
    email: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, pattern=r"^\S+@\S+\.\S+$")]
    name: Annotated[str, _text(0, 120)] = ""
    password: str = Field("", max_length=128)


async def _role(db: AsyncSession, item_id: str | None) -> AdminRole:
    uid = as_uuid(item_id)
    role = await db.get(AdminRole, uid) if uid else None
    if role is None:
        raise NotFoundError("Role not found.")
    return role


async def _role_out(db: AsyncSession, role: AdminRole) -> dict[str, Any]:
    members = await db.scalar(
        select(func.count(User.id)).where(User.admin_role_id == role.id, User.role == UserRole.ADMIN)
    )
    return {
        "id": str(role.id),
        "name": role.name,
        "description": role.description,
        "permissions": normalise(role.permissions),
        "members": int(members or 0),
    }


async def _staff_out(db: AsyncSession, user: User) -> dict[str, Any]:
    role = await db.get(AdminRole, user.admin_role_id) if user.admin_role_id else None
    return {
        "id": str(user.id),
        "name": user.full_name,
        "email": user.email,
        "status": "active" if user.is_active else "suspended",
        "isSuperAdmin": user.is_super_admin,
        "roleId": str(role.id) if role else None,
        "roleName": role.name if role else None,
    }


async def _apply_role(db: AsyncSession, role: AdminRole, body: RoleIn) -> None:
    clash = await db.scalar(
        select(AdminRole.id).where(func.lower(AdminRole.name) == body.name.lower(), AdminRole.id != role.id)
    )
    if clash is not None:
        raise ConflictError("A role with this name already exists.")
    role.name = body.name
    role.description = body.description
    role.permissions = normalise(body.permissions)


async def _apply_access(db: AsyncSession, user: User, body: AccessIn) -> None:
    if not body.isSuperAdmin and not body.roleId:
        raise ValidationError("Choose a role, or make this person a super admin.")
    user.role = UserRole.ADMIN
    user.is_super_admin = body.isSuperAdmin
    user.admin_role_id = None if body.isSuperAdmin else (await _role(db, body.roleId)).id


async def _other_admin(db: AsyncSession, item_id: str, actor: User) -> User:
    uid = as_uuid(item_id)
    user = await db.get(User, uid) if uid else None
    if user is None or user.role != UserRole.ADMIN:
        raise NotFoundError("Administrator not found.")
    # Because the actor stays a super admin, at least one always remains.
    if user.id == actor.id:
        raise ConflictError("You cannot change your own access.")
    return user


@router.get("/roles")
async def list_roles(admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)):
    roles = (await db.scalars(select(AdminRole).order_by(AdminRole.name))).all()
    return [await _role_out(db, role) for role in roles]


@router.post("/roles", status_code=status.HTTP_201_CREATED)
async def create_role(body: RoleIn, admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)):
    role = AdminRole(name="", permissions=[])
    await _apply_role(db, role, body)
    db.add(role)
    await db.flush()
    await audit_service.record(db, admin.id, "role.created", "AdminRole", role.id, {"permissions": role.permissions})
    await db.commit()
    return await _role_out(db, role)


@router.put("/roles/{item_id}")
async def update_role(
    item_id: str, body: RoleIn, admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)
):
    role = await _role(db, item_id)
    await _apply_role(db, role, body)
    await audit_service.record(db, admin.id, "role.updated", "AdminRole", role.id, {"permissions": role.permissions})
    await db.commit()
    return await _role_out(db, role)


@router.delete("/roles/{item_id}")
async def delete_role(item_id: str, admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)):
    role = await _role(db, item_id)
    if (await _role_out(db, role))["members"]:
        raise ConflictError("Move its administrators to another role first.")
    await db.delete(role)
    await audit_service.record(db, admin.id, "role.deleted", "AdminRole", role.id, {"name": role.name})
    await db.commit()
    return {"deleted": True}


@router.get("/staff")
async def list_staff(admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)):
    users = (await db.scalars(select(User).where(User.role == UserRole.ADMIN).order_by(User.created_at))).all()
    return [await _staff_out(db, user) for user in users]


@router.post("/staff", status_code=status.HTTP_201_CREATED)
async def add_staff(body: StaffIn, admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)):
    user = await db.scalar(select(User).where(func.lower(User.email) == body.email))
    if user is None:
        if len(body.name) < 2 or len(body.password) < 8:
            raise ValidationError("A new account needs a name and a password of at least 8 characters.")
        user = User(
            full_name=body.name,
            email=body.email,
            password_hash=hash_password(body.password),
            is_active=True,
            email_verified=True,
        )
        await _apply_access(db, user, body)
        db.add(user)
    elif user.role == UserRole.ADMIN:
        raise ConflictError("This person is already an administrator.")
    else:
        # An existing member keeps their own password.
        await _apply_access(db, user, body)
    await db.flush()
    await audit_service.record(db, admin.id, "staff.added", "User", user.id, {"email": user.email})
    await db.commit()
    return await _staff_out(db, user)


@router.patch("/staff/{item_id}")
async def change_staff(
    item_id: str, body: AccessIn, admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)
):
    user = await _other_admin(db, item_id, admin)
    await _apply_access(db, user, body)
    await audit_service.record(
        db, admin.id, "staff.changed", "User", user.id, {"email": user.email, "superAdmin": body.isSuperAdmin}
    )
    await db.commit()
    return await _staff_out(db, user)


@router.delete("/staff/{item_id}")
async def remove_staff(item_id: str, admin: User = Depends(require_super_admin), db: AsyncSession = Depends(get_db)):
    user = await _other_admin(db, item_id, admin)
    user.role = UserRole.STUDENT
    user.is_super_admin = False
    user.admin_role_id = None
    await audit_service.record(db, admin.id, "staff.removed", "User", user.id, {"email": user.email})
    await db.commit()
    return {"deleted": True}
