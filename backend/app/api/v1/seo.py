"""What search engines and link previews see.

The site is drawn in the browser, so crawlers get a plain page for each public address
(set up in the web server) and a sitemap listing everything worth indexing.
"""

import json
from html import escape
from typing import Any

from fastapi import APIRouter, Depends, Response
from fastapi.responses import HTMLResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.richtext import plain_text
from app.db.session import get_db
from app.models.course import Course
from app.models.package import Package
from app.models.product import Product
from app.services import safepay_service

router = APIRouter(prefix="/seo", tags=["seo"])

NAME = "SkillsTree"
DEFAULT_DESCRIPTION = (
    "SkillsTree offers practical online courses in career-ready packages, a shop, "
    "and a simple single-level referral programme."
)

# Public pages with fixed text: address, title and description.
PAGES: dict[str, tuple[str, str]] = {
    "/": (f"{NAME} | Learn skills that pay", DEFAULT_DESCRIPTION),
    "/courses": (f"Online courses | {NAME}", "Browse practical, project-based online courses you can finish at your own pace."),
    "/packages": (f"Course packages | {NAME}", "Career-ready bundles of courses at one price, with lifetime access."),
    "/shop": (f"Shop | {NAME}", "Browse our products with delivery to your door and easy order tracking."),
    "/about": (f"About us | {NAME}", "Who we are, how our learning packages work and why learners choose SkillsTree."),
    "/blogs": (f"Blog | {NAME}", "Articles and learning tips from the SkillsTree team."),
    "/reviews": (f"Student reviews | {NAME}", "What learners say about their SkillsTree courses and packages."),
    "/contact": (f"Contact us | {NAME}", "Questions about a course, package or order? Send us a message."),
    "/terms": (f"Terms of use | {NAME}", "Plain-language terms for using SkillsTree, buying a package and joining the affiliate programme."),
    "/privacy": (f"Privacy policy | {NAME}", "What information SkillsTree collects, why we use it and the choices you have."),
    "/refund-policy": (f"Refund policy | {NAME}", "When and how to request a refund for a SkillsTree package purchase."),
    "/return-policy": (f"Shop return policy | {NAME}", "How returns and exchanges work for products bought from the SkillsTree shop."),
}


def _base() -> str:
    return safepay_service.site_url() or "https://skillstree.online"


def _short(text: str, limit: int = 160) -> str:
    text = plain_text(text)
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _image_url(kind: str, value: str | None) -> str:
    if not value:
        return ""
    if value.startswith("https://"):
        return value
    folder = "product-images" if kind == "product" else "course-images"
    return f"{_base()}/api/v1/compat/{folder}/{value}"


def _document(
    *, path: str, title: str, description: str, image: str = "", kind: str = "website", data: dict[str, Any] | None = None,
    heading: str = "", body: str = "", noindex: bool = False,
) -> str:
    url = f"{_base()}{path}"
    description = _short(description)
    head = [
        f"<title>{escape(title)}</title>",
        f'<meta name="description" content="{escape(description, quote=True)}">',
        f'<link rel="canonical" href="{escape(url, quote=True)}">',
        f'<meta property="og:site_name" content="{NAME}">',
        f'<meta property="og:type" content="{kind}">',
        f'<meta property="og:title" content="{escape(title, quote=True)}">',
        f'<meta property="og:description" content="{escape(description, quote=True)}">',
        f'<meta property="og:url" content="{escape(url, quote=True)}">',
        f'<meta name="twitter:card" content="{"summary_large_image" if image else "summary"}">',
        f'<meta name="twitter:title" content="{escape(title, quote=True)}">',
        f'<meta name="twitter:description" content="{escape(description, quote=True)}">',
    ]
    if image:
        head += [f'<meta property="og:image" content="{escape(image, quote=True)}">', f'<meta name="twitter:image" content="{escape(image, quote=True)}">']
    if noindex:
        head.append('<meta name="robots" content="noindex">')
    if data:
        payload = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
        head.append(f'<script type="application/ld+json">{payload}</script>')
    nav = "".join(
        f'<a href="{escape(item)}">{escape(label)}</a> '
        for item, label in (("/", "Home"), ("/courses", "Courses"), ("/packages", "Packages"), ("/shop", "Shop"), ("/about", "About"), ("/contact", "Contact"))
    )
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        + "".join(head)
        + f"</head><body><header><nav>{nav}</nav></header><main><h1>{escape(heading or title)}</h1>"
        f"<p>{escape(description)}</p>{body}</main></body></html>"
    )


def _html(content: str, status_code: int = 200) -> HTMLResponse:
    return HTMLResponse(content, status_code=status_code, headers={"Cache-Control": "public, max-age=300"})


@router.get("/page/{path:path}")
async def page(path: str, db: AsyncSession = Depends(get_db)):
    route = "/" + path.strip("/")
    if route in PAGES:
        title, description = PAGES[route]
        data = None
        if route == "/":
            data = {
                "@context": "https://schema.org",
                "@type": "Organization",
                "name": NAME,
                "url": _base(),
                "logo": f"{_base()}/favicon.svg",
            }
        return _html(_document(path=route, title=title, description=description, data=data))

    parts = route.strip("/").split("/")
    if len(parts) == 2 and parts[0] == "courses":
        course = await db.scalar(select(Course).where(Course.slug == parts[1], Course.is_published.is_(True)))
        if course is not None:
            image = _image_url("course", course.thumbnail_url)
            data = {
                "@context": "https://schema.org",
                "@type": "Course",
                "name": course.title,
                "description": _short(course.description, 300),
                "provider": {"@type": "Organization", "name": NAME, "sameAs": _base()},
            }
            if image:
                data["image"] = image
            return _html(
                _document(
                    path=route, title=f"{course.title} | {NAME}", description=course.description or DEFAULT_DESCRIPTION,
                    image=image, data=data, heading=course.title,
                )
            )
    if len(parts) == 2 and parts[0] == "packages":
        package = await db.scalar(select(Package).where(Package.slug == parts[1], Package.is_active.is_(True)))
        if package is not None:
            image = _image_url("course", package.thumbnail_url)
            data = {
                "@context": "https://schema.org",
                "@type": "Product",
                "name": package.name,
                "description": _short(package.description, 300),
                "offers": {"@type": "Offer", "price": f"{package.price:.2f}", "priceCurrency": package.currency, "availability": "https://schema.org/InStock", "url": f"{_base()}{route}"},
            }
            if image:
                data["image"] = image
            return _html(
                _document(path=route, title=f"{package.name} | {NAME}", description=package.description or DEFAULT_DESCRIPTION, image=image, data=data, heading=package.name)
            )
    if len(parts) == 2 and parts[0] == "shop":
        product = await db.scalar(select(Product).where(Product.slug == parts[1], Product.is_active.is_(True)))
        if product is not None:
            image = _image_url("product", (product.images or [None])[0])
            data = {
                "@context": "https://schema.org",
                "@type": "Product",
                "name": product.name,
                "description": _short(product.description, 300),
                "offers": {
                    "@type": "Offer",
                    "price": f"{product.price:.2f}",
                    "priceCurrency": "PKR",
                    "availability": "https://schema.org/InStock" if product.stock > 0 else "https://schema.org/OutOfStock",
                    "url": f"{_base()}{route}",
                },
            }
            if image:
                data["image"] = image
            return _html(
                _document(
                    path=route, title=f"{product.name} | {NAME}", description=product.description or DEFAULT_DESCRIPTION,
                    image=image, kind="product", data=data, heading=product.name,
                )
            )

    # Anything else (account pages, checkout, unknown addresses) is kept out of search results.
    not_found = _document(path=route, title=f"Page not found | {NAME}", description=DEFAULT_DESCRIPTION, noindex=True)
    return _html(not_found, 404)


@router.get("/sitemap.xml")
async def sitemap(db: AsyncSession = Depends(get_db)):
    base = _base()
    entries: list[tuple[str, str]] = [(path, "") for path in PAGES]
    for slug, stamp in (await db.execute(select(Course.slug, Course.updated_at).where(Course.is_published.is_(True)))).all():
        entries.append((f"/courses/{slug}", stamp.date().isoformat() if stamp else ""))
    for slug, stamp in (await db.execute(select(Package.slug, Package.updated_at).where(Package.is_active.is_(True)))).all():
        entries.append((f"/packages/{slug}", stamp.date().isoformat() if stamp else ""))
    for slug, stamp in (await db.execute(select(Product.slug, Product.updated_at).where(Product.is_active.is_(True)))).all():
        entries.append((f"/shop/{slug}", stamp.date().isoformat() if stamp else ""))
    rows = "".join(
        f"<url><loc>{escape(base + ('' if path == '/' else path))}{'/' if path == '/' else ''}</loc>"
        + (f"<lastmod>{stamp}</lastmod>" if stamp else "")
        + "</url>"
        for path, stamp in entries
    )
    xml = f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{rows}</urlset>'
    return Response(xml, media_type="application/xml", headers={"Cache-Control": "public, max-age=3600"})
