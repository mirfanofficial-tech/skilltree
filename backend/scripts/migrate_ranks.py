"""One-off: add the admin-managed rank system.

Creates the ``rank_tiers`` table, adds the cached sales/rank columns to
``affiliates``, seeds the default ladder, and recalculates every affiliate.
Safe to run more than once.
"""

import asyncio
from decimal import Decimal

from sqlalchemy import inspect, select, text

import app.models  # noqa: F401  # registers every table for create_all
from app.db.base import Base
from app.db.session import AsyncSessionLocal, engine
from app.models.rank import RankTier
from app.services import rank_service


async def main() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

        def affiliate_columns(sync_conn) -> set[str]:
            return {column["name"] for column in inspect(sync_conn).get_columns("affiliates")}

        existing = await conn.run_sync(affiliate_columns)
        dialect = conn.dialect.name

        additions: list[str] = []
        if "total_sales" not in existing:
            additions.append("ADD COLUMN total_sales NUMERIC(12, 2) NOT NULL DEFAULT 0")
        if "rank_id" not in existing:
            if dialect == "postgresql":
                additions.append(
                    "ADD COLUMN rank_id UUID REFERENCES rank_tiers(id) ON DELETE SET NULL"
                )
            else:
                additions.append("ADD COLUMN rank_id CHAR(32)")
        if "rank_updated_at" not in existing:
            timestamp = "TIMESTAMP WITH TIME ZONE" if dialect == "postgresql" else "DATETIME"
            additions.append(f"ADD COLUMN rank_updated_at {timestamp}")

        for clause in additions:
            await conn.execute(text(f"ALTER TABLE affiliates {clause}"))
            print(f"  affiliates: {clause}")

        if "rank_id" not in existing and dialect == "postgresql":
            await conn.execute(
                text("CREATE INDEX IF NOT EXISTS ix_affiliates_rank_id ON affiliates (rank_id)")
            )

    async with AsyncSessionLocal() as db:
        for name, slug, min_sales, sort_order in rank_service.DEFAULT_RANKS:
            tier = await db.scalar(select(RankTier).where(RankTier.slug == slug))
            if tier is None:
                db.add(
                    RankTier(
                        name=name,
                        slug=slug,
                        min_sales=Decimal(min_sales),
                        sort_order=sort_order,
                        is_active=True,
                    )
                )
                print(f"  created rank: {name} ({min_sales}+)")
        await db.flush()
        updated = await rank_service.recalculate_all(db)
        await db.commit()
        print(f"Rank migration complete. Recalculated {updated} affiliates.")


if __name__ == "__main__":
    asyncio.run(main())
