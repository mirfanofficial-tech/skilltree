from decimal import Decimal

from app.core.config import settings
from app.tests.conftest import create_course
from app.tests.test_product_orders import make_product

BASE = "/api/v1/seo"


async def test_crawlers_get_titles_and_structured_data(client, db_session, monkeypatch):
    monkeypatch.setattr(settings, "SITE_URL", "https://skillstree.online")
    course = await create_course(db_session)
    course.thumbnail_url = "https://img.example.com/c.jpg"
    product = await make_product(db_session, name="Belt", slug="belt", price=Decimal("1200"), images=["https://img.example.com/b.jpg"])
    await db_session.commit()

    home = await client.get(f"{BASE}/page/")
    assert home.status_code == 200 and "<title>SkillsTree | Learn skills that pay</title>" in home.text
    assert 'rel="canonical" href="https://skillstree.online/"' in home.text

    page = await client.get(f"{BASE}/page/courses/{course.slug}")
    assert page.status_code == 200 and "Course One | SkillsTree" in page.text
    assert '"@type": "Course"' in page.text and 'og:image" content="https://img.example.com/c.jpg"' in page.text

    shop = await client.get(f"{BASE}/page/shop/{product.slug}")
    assert '"priceCurrency": "PKR"' in shop.text and "InStock" in shop.text and "1200.00" in shop.text

    # Unknown and private addresses are not indexed.
    missing = await client.get(f"{BASE}/page/courses/nothing-here")
    assert missing.status_code == 404 and "noindex" in missing.text
    assert (await client.get(f"{BASE}/page/dashboard")).status_code == 404


async def test_sitemap_lists_public_pages_only(client, db_session, monkeypatch):
    monkeypatch.setattr(settings, "SITE_URL", "https://skillstree.online")
    live = await create_course(db_session, slug="live-course")
    await create_course(db_session, slug="draft-course", published=False)
    await db_session.commit()
    xml = (await client.get(f"{BASE}/sitemap.xml")).text
    assert "<loc>https://skillstree.online/</loc>" in xml and "<loc>https://skillstree.online/shop</loc>" in xml
    assert f"/courses/{live.slug}" in xml and "draft-course" not in xml
    assert "/admin" not in xml and "/dashboard" not in xml
