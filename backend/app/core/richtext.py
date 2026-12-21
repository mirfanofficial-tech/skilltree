"""Descriptions written in the admin rich text editor: keep a safe set of tags, and read them back as plain text."""

import html
import re

import nh3

ALLOWED_TAGS = {"p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "h2", "h3", "blockquote", "a", "hr"}
ALLOWED_ATTRIBUTES = {"a": {"href", "target"}}
ALLOWED_SCHEMES = {"http", "https", "mailto"}
_TAG = re.compile(r"<[^>]+>")
_BREAKS = re.compile(r"</(p|li|h2|h3|blockquote)>|<br\s*/?>", re.IGNORECASE)


def clean_html(value: str | None) -> str:
    """Strip everything but simple formatting; links open safely in a new tab."""
    text = (value or "").strip()
    if not text:
        return ""
    return nh3.clean(
        text,
        tags=ALLOWED_TAGS,
        attributes=ALLOWED_ATTRIBUTES,
        url_schemes=ALLOWED_SCHEMES,
        link_rel="noopener noreferrer nofollow",
        strip_comments=True,
    )


def plain_text(value: str | None) -> str:
    """The words of a description with the tags removed, for search results, link previews and cards."""
    text = _BREAKS.sub(" ", value or "")
    return re.sub(r"\s+", " ", html.unescape(_TAG.sub("", text))).strip()
