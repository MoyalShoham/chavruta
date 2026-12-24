"""The Hebrew names the app shows for books are the library's own and the ones the server reads in a
question: the frontend keeps them (names.ts) so that a place can be named without a request."""

from __future__ import annotations

import re

from chavruta.corpus import CORPUS
from chavruta.mentions import TANAKH
from tests.conftest import BACKEND

NAMES = (BACKEND.parent / "frontend/src/names.ts").read_text(encoding="utf-8")


def shown() -> dict[str, str]:
    """Every "title: 'שם'" pair of names.ts."""
    pairs = re.findall(r"^  (?:'([^']+)'|(\w+)): '([^']+)',$", NAMES, re.M)
    return {quoted or bare: he for quoted, bare, he in pairs}


def test_every_book_of_the_library_has_its_hebrew_name_in_the_app() -> None:
    names = shown()
    for work in CORPUS:
        if work.base_title or work.title.startswith("Mishnah "):  # built on the tractate's name
            continue
        assert names.get(work.title) == work.he_title, work.title
    built = dict(re.findall(r"opens: '([^']+)', he: '([^']+)'", NAMES))
    for work in CORPUS:
        for opens, he in built.items():
            if work.title.startswith(opens):
                name = he + names[work.title.removeprefix(opens)]
                assert name.replace("״", '"') == work.he_title


def test_the_books_of_tanakh_go_by_the_names_the_server_reads() -> None:
    names = shown()
    for title, (_, hebrew) in TANAKH.items():
        for book in (title, f"I {title}", f"II {title}"):
            if book in names:
                assert re.sub(r" [אב]$", "", names[book]) in hebrew, book
        assert title in names or f"I {title}" in names
