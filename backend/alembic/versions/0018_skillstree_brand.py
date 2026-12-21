"""show the SkillsTree name wherever older brand names were stored as data

Revision ID: 0018_skillstree_brand
Revises: 0017_leads
Create Date: 2026-12-21
"""

import json
from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0018_skillstree_brand"
down_revision: str | None = "0017_leads"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OLD_NAMES = ("SofSkills", "SkillSoft", "SkillTree")
OLD_EMAILS = ("support@sofskills.com", "support@skilltree.com", "hello@skilltree.com")


def _rename(text: str) -> str:
    for name in OLD_NAMES:
        text = text.replace(name, "SkillsTree")
    for email in OLD_EMAILS:
        text = text.replace(email, "support@skillstree.online")
    return text


def upgrade() -> None:
    bind = op.get_bind()
    courses = sa.table("courses", sa.column("instructor", sa.String))
    for name in OLD_NAMES:
        bind.execute(courses.update().where(courses.c.instructor == name).values(instructor="SkillsTree"))

    settings = sa.table("settings", sa.column("key", sa.String), sa.column("value", sa.JSON().with_variant(postgresql.JSONB(), "postgresql")))
    for key, value in bind.execute(sa.select(settings.c.key, settings.c.value)).all():
        before = json.dumps(value, ensure_ascii=False)
        after = _rename(before)
        if after != before:
            bind.execute(settings.update().where(settings.c.key == key).values(value=json.loads(after)))


def downgrade() -> None:
    # Names are not restored: the previous spellings were not recorded.
    pass
