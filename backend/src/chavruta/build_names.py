"""Builds mishneh_torah.json: every book of the Mishneh Torah by the names an answer may use.

    python -m chavruta.build_names

An answer writes "Rambam, Hilchot De'ot 6:8" or "רמב"ם הלכות אבל יד, ב" where Sefaria's title is
"Mishneh Torah, Human Dispositions" or "Mishneh Torah, Mourning". The mention check (mentions.py)
must resolve those names to the book that was sent, or it flags a source that was there (two of
the three flagged answers on the lookup holdout). The names come from Sefaria's own alternate
titles for each book, with the "Rambam, " / "Hilchot " parts removed. The file is committed; this
module only rebuilds it.
"""

from __future__ import annotations

import json
import re
import urllib.parse
from pathlib import Path
from typing import Any

from chavruta.sefaria import SefariaClient

OUT = Path(__file__).with_name("mishneh_torah.json")
PREFIX = "Mishneh Torah, "

_EN_WORK = re.compile(r"^(?:Mishneh Torah|Rambam|Maimonides)(?:'s)?,?\s+", re.IGNORECASE)
_EN_LAWS = re.compile(r"^(?:Laws of(?: the)?|Hilchot|Hilkhot|Hilchos|Hil\.)\s+", re.IGNORECASE)
_HE_WORK = re.compile(r"^(?:רמב[\"״”]ם|משנה תורה),?\s+")
_HE_LAWS = re.compile(r"^(?:הלכות|הל['׳])\s+")


def book_names(title: str, alternates: list[dict[str, Any]]) -> dict[str, list[str]]:
    """The English and Hebrew names of one book, from Sefaria's titles for it."""
    names: dict[str, set[str]] = {"en": {title.removeprefix(PREFIX)}, "he": set()}
    for t in alternates:
        lang, text = t.get("lang"), str(t.get("text", "")).strip()
        if "<" in text or ">" in text:  # a few alternate titles carry markup
            continue
        if lang == "en" and _EN_WORK.match(text):
            name = _EN_LAWS.sub("", _EN_WORK.sub("", text))
            names["en"].add(name)
        elif lang == "he" and _HE_WORK.match(text):
            names["he"].add(_HE_LAWS.sub("", _HE_WORK.sub("", text)))
    return {k: sorted(n for n in v if len(n) > 1) for k, v in names.items()}


def build(client: SefariaClient) -> dict[str, dict[str, list[str]]]:
    toc = client._get("index")
    titles: list[str] = []

    def walk(nodes: list[dict[str, Any]], path: tuple[str, ...]) -> None:
        for n in nodes:
            if "contents" in n:
                walk(n["contents"], (*path, str(n.get("category"))))
            elif "Mishneh Torah" in path and str(n.get("title", "")).startswith(PREFIX):
                titles.append(n["title"])

    walk(toc, ())
    out = {}
    for title in titles:
        raw = client._get(f"v2/raw/index/{urllib.parse.quote(title.replace(' ', '_'))}")
        out[title] = book_names(title, raw.get("schema", {}).get("titles", []))
    return out


def main() -> int:
    books = build(SefariaClient(min_interval=0.25))
    OUT.write_text(json.dumps(books, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(books)} books -> {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
