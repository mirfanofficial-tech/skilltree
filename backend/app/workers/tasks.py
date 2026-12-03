"""ARQ worker for commission approval and cleanup jobs."""

from datetime import UTC, datetime, timedelta
from typing import Any, cast

from arq import cron
from arq.connections import RedisSettings
from sqlalchemy import delete
from sqlalchemy.engine import CursorResult

from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.models.referral_click import ReferralClick
from app.services import commission_service


async def approve_commissions(ctx=None) -> int:
    async with AsyncSessionLocal() as db:
        count = await commission_service.approve_due(db)
        await db.commit()
    return count


async def cleanup_expired_clicks(ctx=None) -> int:
    cutoff = datetime.now(UTC) - timedelta(days=90)
    async with AsyncSessionLocal() as db:
        result = await db.execute(delete(ReferralClick).where(ReferralClick.created_at < cutoff))
        await db.commit()
    return int(cast(CursorResult[Any], result).rowcount or 0)


class WorkerSettings:
    functions = [approve_commissions, cleanup_expired_clicks]
    cron_jobs = [
        cron(approve_commissions, minute=set(range(60)), second=0),
        cron(cleanup_expired_clicks, hour=3, minute=0, second=0),
    ]
    redis_settings = RedisSettings.from_dsn(settings.REDIS_URL)
