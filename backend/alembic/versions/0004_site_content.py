"""add admin-managed reviews, team members and FAQs

The tables start with the copy that used to be hardcoded in the frontend.

Revision ID: 0004_site_content
Revises: 0003_ranks_package_marketing
Create Date: 2026-12-03
"""

from collections.abc import Sequence
from uuid import uuid4

import sqlalchemy as sa

from alembic import op

revision: str = "0004_site_content"
down_revision: str | None = "0003_ranks_package_marketing"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

REVIEWS = [
    {
        "name": "Hira S.",
        "detail": "Digital Marketing Basics",
        "quote": "I finally finished a course instead of collecting bookmarks. The package structure kept me moving from one lesson to the next.",
    },
    {
        "name": "Ali R.",
        "detail": "Affiliate partner",
        "quote": "The affiliate side is refreshingly simple: share a package, earn on real sales and skip the team-building pressure.",
    },
    {
        "name": "Fatima N.",
        "detail": "Freelancing Essentials",
        "quote": "Paying with JazzCash took a minute, and the lessons unlocked after approval. Clear and straightforward from start to finish.",
    },
    {
        "name": "Hamza T.",
        "detail": "Video Editing Starter",
        "quote": "Short lessons, practical tasks and no fluff. I used the editing checklist on my first client project the same week.",
    },
    {
        "name": "Zainab M.",
        "detail": "Basic Bundle",
        "quote": "The free previews helped me choose the right bundle before spending anything. More platforms should work this way.",
    },
    {
        "name": "Umar K.",
        "detail": "Design & Growth",
        "quote": "Support replied with actual answers instead of canned responses, and the refund policy was easy to understand.",
    },
]

TEAM = [
    {
        "name": "Ayesha Khan",
        "role": "Digital Marketing Lead",
        "bio": "Turns campaigns into repeatable playbooks learners can run for their own projects.",
        "tags": ["SEO", "Paid social"],
    },
    {
        "name": "Bilal Ahmed",
        "role": "Freelancing & Growth Mentor",
        "bio": "Helps learners package their first service and find their first paying client.",
        "tags": ["Upwork", "Positioning"],
    },
    {
        "name": "Sana Malik",
        "role": "Video Editing Coach",
        "bio": "Teaches story-first editing for short-form video that holds attention.",
        "tags": ["Premiere Pro", "Short-form"],
    },
    {
        "name": "Usman Raza",
        "role": "Web & Product Trainer",
        "bio": "Builds practical web projects with learners instead of teaching theory in isolation.",
        "tags": ["React", "Product"],
    },
]

FAQS = [
    {
        "question": "How do I get access to the courses?",
        "answer": "Choose a package, complete checkout and the courses included in that package appear in your student dashboard. You can start the first free preview lesson on any course page before you buy.",
    },
    {
        "question": "Can I preview a lesson before purchasing?",
        "answer": "Yes. Lessons marked “Free preview” can be watched directly on the course page. The remaining lessons unlock after your purchase is approved.",
    },
    {
        "question": "How does the affiliate commission work?",
        "answer": "It is a single-level programme: you earn a commission only when someone buys a package through your referral link. You never earn anything for signing people up or recruiting other affiliates. Each package has its own commission rate, shown on its detail page.",
    },
    {
        "question": "What if a course is not right for me?",
        "answer": "We want learning to feel low-risk. Review our refund policy for the current refund window and how to submit a request; the policy page always reflects the admin-configurable setting.",
    },
]


def _common() -> list[sa.Column]:
    return [
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
    ]


def _ensure(name: str, columns: list[sa.Column], rows: list[dict]) -> None:
    """Create the table if needed and fill it when it is empty."""
    bind = op.get_bind()
    if not sa.inspect(bind).has_table(name):
        op.create_table(name, *_common(), *columns)
        op.create_index(f"ix_{name}_is_active", name, ["is_active"])
    table = sa.table(
        name,
        sa.column("id", sa.Uuid(as_uuid=True)),
        sa.column("sort_order", sa.Integer()),
        sa.column("is_active", sa.Boolean()),
        *[sa.column(column.name, column.type) for column in columns],
    )
    if bind.execute(sa.select(sa.func.count()).select_from(table)).scalar_one() == 0:
        op.bulk_insert(
            table,
            [{"id": uuid4(), "sort_order": index, "is_active": True, **row} for index, row in enumerate(rows, 1)],
        )


def upgrade() -> None:
    _ensure(
        "reviews",
        [
            sa.Column("name", sa.String(120), nullable=False),
            sa.Column("detail", sa.String(160), nullable=False, server_default=""),
            sa.Column("quote", sa.Text(), nullable=False),
            sa.Column("rating", sa.Integer(), nullable=False, server_default="5"),
        ],
        [{**row, "rating": 5} for row in REVIEWS],
    )
    _ensure(
        "team_members",
        [
            sa.Column("name", sa.String(120), nullable=False),
            sa.Column("role", sa.String(120), nullable=False),
            sa.Column("bio", sa.Text(), nullable=False, server_default=""),
            sa.Column("tags", sa.JSON(), nullable=False),
        ],
        TEAM,
    )
    _ensure(
        "faqs",
        [
            sa.Column("question", sa.String(300), nullable=False),
            sa.Column("answer", sa.Text(), nullable=False),
        ],
        FAQS,
    )


def downgrade() -> None:
    for name in ("faqs", "team_members", "reviews"):
        op.drop_table(name)
