"""A word of the daf in the dictionaries Sefaria serves: Jastrow for the Talmud's Aramaic and
Hebrew, and Brown-Driver-Briggs for the Bible's.

Only lexicons in `CANDIDATES` keep their definitions, and only once Sefaria's own version list says
their license is open (decision 4): the API that looks a word up does not report a license, so it
is read from the lexicon's index, as for every text. Any other lexicon in the response (Klein's is
CC-BY-NC) is reduced to its name before it is cached, and listed as not shown, with its license.

Definitions arrive as HTML. They are turned into runs of plain text here, a run that cites a
passage carrying its ref, so nothing Sefaria sends is rendered as markup.

An abbreviation (א"ל, ר', גמ׳) is not looked up: without its mark it is the letters of another word,
and a lexicon would answer with that word's meaning.
"""

from __future__ import annotations

import html
import re
from html.parser import HTMLParser
from typing import Any

from chavruta.sefaria import SefariaClient, SefariaError, is_open
from chavruta.text import strip_marks

# Lexicon name -> its index on Sefaria, in the order they are shown.
CANDIDATES: dict[str, str] = {
    "Jastrow Dictionary": "Jastrow",
    "BDB Aramaic Dictionary": "BDB Aramaic",
    "BDB Dictionary": "BDB",
}
MAX_ENTRIES = 12
MAX_SENSES = 40
UNKNOWN = "unknown"
# Letters with their niqqud, and the geresh or gershayim of an abbreviation, as Hebrew marks or as
# ASCII quotes. Maqaf, paseq and sof pasuq stand between words, never in one (text.py).
WORD = re.compile(
    "^[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7א-ת\ufb1d-\ufb4f\u034f\u05f3\u05f4\"']{1,40}$"
)
_ABBREVIATION = re.compile("[\u05f3\u05f4\"']")
_LETTERS = re.compile(r"[^א-ת]")


class WordError(ValueError):
    pass


def bare(word: str) -> str:
    """The letters of a word as it stands in the daf, without niqqud."""
    return _LETTERS.sub("", strip_marks(word))


def is_abbreviation(word: str) -> bool:
    """Initials, a shortened word or a number in letters: א"ל, ר', גמ׳, ל״ז."""
    return bool(_ABBREVIATION.search(word))


class _Runs(HTMLParser):
    """HTML to runs of text: {"text"}, with "ref" inside a link to a passage, "i" in italics."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.runs: list[dict[str, Any]] = []
        self._ref: list[str | None] = []
        self._italic = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "a":
            self._ref.append(dict(attrs).get("data-ref"))
        elif tag in ("i", "em"):
            self._italic += 1

    def handle_endtag(self, tag: str) -> None:
        if tag == "a" and self._ref:
            self._ref.pop()
        elif tag in ("i", "em") and self._italic:
            self._italic -= 1

    def handle_data(self, data: str) -> None:
        if not data:
            return
        run: dict[str, Any] = {"text": data}
        ref = next((r for r in reversed(self._ref) if r), None)
        if ref:
            run["ref"] = ref
        if self._italic:
            run["i"] = True
        last = self.runs[-1] if self.runs else None
        if last and {k: v for k, v in last.items() if k != "text"} == {
            k: v for k, v in run.items() if k != "text"
        }:
            last["text"] += data
        else:
            self.runs.append(run)


def runs(definition: str) -> list[dict[str, Any]]:
    """A definition's HTML as runs of plain text, spaces collapsed."""
    parser = _Runs()
    parser.feed(definition)
    parser.close()
    out: list[dict[str, Any]] = []
    for r in parser.runs:
        text = re.sub(r"\s+", " ", html.unescape(r["text"]))
        if text.strip() or (out and text == " "):
            out.append({**r, "text": text})
    if out:
        out[0]["text"] = out[0]["text"].lstrip()
        out[-1]["text"] = out[-1]["text"].rstrip()
    return [r for r in out if r["text"]]


def _label(value: Any) -> str:
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, dict):
        return " ".join(str(v).strip() for v in value.values() if isinstance(v, str | int) and str(v).strip())
    if isinstance(value, int):
        return str(value)
    return ""


_SENSE_LABELS = (("number", "number"), ("num", "number"), ("grammar", "grammar"), ("form", "form"))


def senses(content: Any) -> list[dict[str, Any]]:
    """The senses of an entry, nested ones flattened with their depth."""
    out: list[dict[str, Any]] = []

    def walk(items: Any, depth: int) -> None:
        for s in items if isinstance(items, list) else []:
            if not isinstance(s, dict) or len(out) >= MAX_SENSES:
                continue
            item: dict[str, Any] = {"depth": depth}
            for key, name in _SENSE_LABELS:
                label = _label(s.get(key))
                if label:
                    item[name] = label
            if isinstance(s.get("definition"), str):
                item["runs"] = runs(s["definition"])
            if len(item) > 1:
                out.append(item)
            walk(s.get("senses"), depth + 1)

    walk(content.get("senses") if isinstance(content, dict) else None, 0)
    return out


def trim(data: Any) -> Any:
    """What is cached of a lookup: entries of candidate lexicons whole, the others by name only."""
    if not isinstance(data, list):
        return data if isinstance(data, dict) and "error" in data else []
    out = []
    for e in data:
        if not isinstance(e, dict) or not isinstance(e.get("headword"), str):
            continue
        lexicon = str(e.get("parent_lexicon") or "")
        raw = e.get("parent_lexicon_details")
        details: dict[str, Any] = raw if isinstance(raw, dict) else {}
        item: dict[str, Any] = {"headword": e["headword"], "lexicon": lexicon}
        if lexicon in CANDIDATES:
            item["version"] = str(details.get("version_title") or "")
            item["senses"] = senses(e.get("content"))
        out.append(item)
    return out


def license_of(client: SefariaClient, index_title: str, version_title: str) -> str:
    """A lexicon's license from Sefaria's list of its versions; "unknown" if it is not listed."""
    for v in client.versions(index_title):
        if v.get("versionTitle") == version_title:
            return str(v.get("license") or UNKNOWN)
    return UNKNOWN


def lookup(client: SefariaClient, word: str, ref: str) -> dict[str, Any]:
    """The entries for a word of a passage, from open lexicons only, Jastrow first."""
    letters = bare(word)
    if not WORD.match(word) or not letters:
        raise WordError("a word is Hebrew letters, with or without niqqud")
    answer: dict[str, Any] = {
        "word": word,
        "letters": letters,
        "ref": ref,
        "abbreviation": is_abbreviation(word),
        "entries": [],
        "skipped": [],
    }
    if answer["abbreviation"]:
        return answer
    data = client.words(letters, ref, trim)
    found = data if isinstance(data, list) else []
    licenses: dict[tuple[str, str], str] = {}
    entries: list[dict[str, Any]] = []
    skipped: dict[str, str] = {}
    unchecked: SefariaError | None = None
    for e in found:
        lexicon = e.get("lexicon", "")
        if lexicon not in CANDIDATES or "senses" not in e:
            skipped.setdefault(lexicon, _license_of_other(client, lexicon))
            continue
        key = (CANDIDATES[lexicon], e.get("version", ""))
        if key not in licenses:
            try:
                licenses[key] = license_of(client, *key)
            except SefariaError as error:  # one lexicon's license must not hide the others
                licenses[key], unchecked = UNKNOWN, error
        if not is_open(licenses[key]):
            skipped.setdefault(lexicon, licenses[key])
            continue
        if e["senses"]:
            entries.append({**e, "license": licenses[key]})
    if unchecked is not None and not entries:
        raise unchecked  # there may be an entry, so "not found" would be untrue
    order = list(CANDIDATES)
    entries.sort(key=lambda e: order.index(e["lexicon"]))
    answer["entries"] = entries[:MAX_ENTRIES]
    answer["skipped"] = [{"lexicon": k, "license": v} for k, v in skipped.items() if k]
    return answer


# Lexicons that are not candidates: their license is shown with "not shown" when the index is known.
_OTHER_INDEX = {"Klein Dictionary": "Klein Dictionary"}


def _license_of_other(client: SefariaClient, lexicon: str) -> str:
    """The license of a lexicon that is not shown either way, so a failure to read it is no matter."""
    index = _OTHER_INDEX.get(lexicon)
    if index is None:
        return UNKNOWN
    try:
        versions = client.versions(index)
    except SefariaError:
        return UNKNOWN
    return str(versions[0].get("license") or UNKNOWN) if versions else UNKNOWN
