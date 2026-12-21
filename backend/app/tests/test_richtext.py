from decimal import Decimal

import pytest

from app.core.richtext import clean_html, plain_text
from app.tests.conftest import create_course, create_package
from app.tests.test_product_orders import admin_headers

BASE = "/api/v1/compat"


def test_clean_html_keeps_formatting_and_drops_dangerous_markup():
    dirty = '<p>Hi <strong>there</strong></p><script>alert(1)</script><a href="javascript:alert(1)">x</a><a href="https://ok.example/p" onclick="x()">ok</a><img src=x onerror=alert(1)>'
    cleaned = clean_html(dirty)
    assert "<strong>there</strong>" in cleaned
    for bad in ("script", "javascript:", "onclick", "onerror", "<img"):
        assert bad not in cleaned
    assert 'href="https://ok.example/p"' in cleaned and "noopener" in cleaned


def test_plain_text_for_previews():
    assert plain_text("<p>One &amp; two</p><ul><li>Three</li><li>Four</li></ul>") == "One & two Three Four"
    assert plain_text("Already plain\ntext") == "Already plain text"


@pytest.mark.parametrize("kind", ["packages", "courses"])
async def test_descriptions_are_cleaned_when_saved(client, db_session, kind):
    course = await create_course(db_session)
    package = await create_package(db_session, [course], price=Decimal("100"))
    await db_session.commit()
    admin = await admin_headers(db_session)
    target = package.id if kind == "packages" else course.id
    saved = await client.put(
        f"{BASE}/admin/{kind}/{target}",
        json={"description": '<p>Good</p><script>bad()</script><h2>Heading</h2>'},
        headers=admin,
    )
    assert saved.status_code == 200
    assert saved.json()["description"] == "<p>Good</p><h2>Heading</h2>"
