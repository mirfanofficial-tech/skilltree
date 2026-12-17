"""Leads: visitors who fill in the website popup or contact form, followed up by admin staff.

Served under ``/compat`` with the camelCase shapes the React app expects.
"""

from datetime import UTC, datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.api.v1.compat import client_ip
from app.core.errors import NotFoundError, ValidationError
from app.core.rate_limit import rate_limiter
from app.db.session import get_db
from app.models.lead import LEAD_STATUSES, Lead
from app.models.user import User
from app.services import audit_service

router = APIRouter(prefix="/compat", tags=["frontend-compat"])


def _text(max_length: int, min_length: int = 0) -> Any:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


class LeadIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: Annotated[str, _text(120, 1)]
    age: Annotated[str, _text(10)] = ""
    whatsapp: Annotated[str, _text(32)] = ""
    email: Annotated[str, _text(254)] = ""
    profession: Annotated[str, _text(120)] = ""
    subject: Annotated[str, _text(160)] = ""
    message: Annotated[str, _text(3000)] = ""
    source: Annotated[str, _text(20)] = "popup"


class LeadUpdate(BaseModel):
    status: str | None = None
    staffNote: Annotated[str, _text(3000)] | None = None


def lead_out(row: Lead) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "source": row.source,
        "name": row.name,
        "age": row.age,
        "whatsapp": row.whatsapp,
        "email": row.email,
        "profession": row.profession,
        "subject": row.subject,
        "message": row.message,
        "status": row.status,
        "staffNote": row.staff_note,
        "contactedAt": row.contacted_at.isoformat() if row.contacted_at else None,
        "createdAt": row.created_at.isoformat(),
    }


async def save_lead(db: AsyncSession, request: Request, body: LeadIn) -> Lead:
    """Store a visitor's details; limited per address so the list cannot be flooded."""
    await rate_limiter.check(f"lead:ip:{client_ip(request)}", 10, 3600)
    row = Lead(**body.model_dump(exclude={"source"}), source="contact" if body.source == "contact" else "popup")
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


@router.post("/leads", status_code=status.HTTP_201_CREATED)
async def create_lead(body: LeadIn, request: Request, db: AsyncSession = Depends(get_db)):
    if not body.whatsapp and not body.email:
        raise ValidationError("Please leave a WhatsApp number or an email so we can reach you.")
    await save_lead(db, request, body)
    return {"success": True, "message": "Thanks! Our team will contact you soon."}


@router.get("/admin/leads")
async def admin_leads(
    status_filter: str = Query("all", alias="status"),
    search: str = "",
    page: int = Query(1, ge=1),
    pageSize: int = Query(20, ge=1, le=100),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    query = select(Lead)
    if status_filter in LEAD_STATUSES:
        query = query.where(Lead.status == status_filter)
    term = search.strip()
    if term:
        like = f"%{term}%"
        query = query.where(or_(Lead.name.ilike(like), Lead.whatsapp.ilike(like), Lead.email.ilike(like)))
    total = await db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = await db.scalars(
        query.order_by(Lead.created_at.desc()).offset((page - 1) * pageSize).limit(pageSize)
    )
    counts = dict((await db.execute(select(Lead.status, func.count(Lead.id)).group_by(Lead.status))).all())
    return {
        "items": [lead_out(row) for row in rows],
        "total": total,
        "page": page,
        "pageSize": pageSize,
        "counts": {name: counts.get(name, 0) for name in LEAD_STATUSES},
    }


async def _find(db: AsyncSession, lead_id: str) -> Lead:
    try:
        row = await db.get(Lead, UUID(lead_id))
    except ValueError:
        row = None
    if row is None:
        raise NotFoundError("Lead not found.")
    return row


@router.patch("/admin/leads/{lead_id}")
async def update_lead(
    lead_id: str, body: LeadUpdate, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    row = await _find(db, lead_id)
    if body.status is not None:
        if body.status not in LEAD_STATUSES:
            raise ValidationError("Unknown status.")
        if body.status != "new" and row.contacted_at is None:
            row.contacted_at = datetime.now(UTC)
        row.status = body.status
    if body.staffNote is not None:
        row.staff_note = body.staffNote
    await audit_service.record(db, admin.id, "leads.updated", "Lead", row.id, {"status": row.status})
    await db.commit()
    await db.refresh(row)
    return lead_out(row)


@router.delete("/admin/leads/{lead_id}")
async def delete_lead(lead_id: str, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    row = await _find(db, lead_id)
    await db.delete(row)
    await audit_service.record(db, admin.id, "leads.deleted", "Lead", row.id)
    await db.commit()
    return {"deleted": True}
