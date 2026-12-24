"""Every daf of the Babylonian Talmud, readable on demand from Sefaria.

The library holds Berakhot, and that is what is searched, ranked and measured. Any other daf can be
opened in the sugya view: it is read from Sefaria when it is asked for, in openly licensed versions
only, with Rashi and Tosafot, and the client caches it. It is not added to the library, so it is not
searched, ranked or measured, and it is marked "From Sefaria" wherever it is shown.

`shas.json` lists the 37 tractates and their amudim, from Sefaria's shape of the Bavli, so the app
does not ask for it on every start. `python -m chavruta.shas` rebuilds it.
"""

from __future__ import annotations

import json
import re
import sys
from collections.abc import Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from chavruta.corpus import Chunk, Skipped, units
from chavruta.lookup import Texts, language_of, open_versions
from chavruta.sefaria import SefariaClient, SefariaError
from chavruta.text import clean, is_mostly_hebrew, is_mostly_latin

SHAS_FILE = Path(__file__).with_name("shas.json")
COMMENTARIES = ("Rashi", "Tosafot")


def amud(index: int) -> str:
    """Sefaria counts a tractate's amudim from 1a: index 0 is 1a, 1 is 1b, 2 is 2a."""
    return f"{index // 2 + 1}{'ab'[index % 2]}"


@dataclass(frozen=True)
class Tractate:
    title: str
    he_title: str
    seder: str
    amudim: tuple[str, ...]  # "2a", "2b", ...: the amudim that have text, in order


_N = "[1-9][0-9]{0,2}"
_LINE = re.compile(rf"(?P<on>(?:Rashi|Tosafot) on )?(?P<amud>[^:]+):{_N}(?(on):{_N})")


class Shas:
    """The tractates in Sefaria's order, and every amud of them as one sequence, so the amud after
    the last of a tractate is the first of the next, as in the Daf Yomi cycle."""

    def __init__(self, tractates: Sequence[Tractate]) -> None:
        self.tractates = tuple(tractates)
        self.by_title = {t.title: t for t in self.tractates}
        self.order = [f"{t.title} {a}" for t in self.tractates for a in t.amudim]
        self._position = {ref: i for i, ref in enumerate(self.order)}

    @classmethod
    def load(cls, path: Path = SHAS_FILE) -> Shas:
        data = json.loads(path.read_text(encoding="utf-8"))
        return cls(
            [Tractate(t["title"], t["he_title"], t["seder"], tuple(t["amudim"])) for t in data["tractates"]]
        )

    def __contains__(self, ref: object) -> bool:
        return ref in self._position

    def tractate_of(self, ref: str) -> Tractate | None:
        return self.by_title.get(ref.rpartition(" ")[0]) if ref in self._position else None

    def normalize(self, ref: str) -> str | None:
        """The amud a reference opens on: an amud is itself, and a whole daf ("Arakhin 14", as the
        Daf Yomi calendar gives it) opens on its first amud. None if it is not a daf of the Bavli."""
        ref = " ".join(ref.split())
        if ref in self._position:
            return ref
        if re.fullmatch(r".+ \d+", ref):
            return next((ref + side for side in "ab" if ref + side in self._position), None)
        return None

    def is_line(self, ref: str) -> bool:
        """Whether a reference is written exactly as a line of an amud ("Shabbat 21b:5"), or as a
        comment of Rashi or Tosafot on one ("Rashi on Shabbat 21b:5:2")."""
        m = _LINE.fullmatch(ref)
        return m is not None and m["amud"] in self._position

    def neighbours(self, ref: str) -> tuple[str | None, str | None]:
        i = self._position.get(ref)
        if i is None:
            return None, None
        return (self.order[i - 1] if i > 0 else None, self.order[i + 1] if i + 1 < len(self.order) else None)

    def as_json(self) -> list[dict[str, Any]]:
        return [
            {"title": t.title, "he_title": t.he_title, "seder": t.seder, "amudim": list(t.amudim)}
            for t in self.tractates
        ]


def tractates_from_shape(shape: Any) -> list[Tractate]:
    """Sefaria's shape of the Bavli: per tractate, the number of lines in each amud from 1a. An amud
    with no lines (1a and 1b, the gaps in Tamid) is not a place to open."""
    if not isinstance(shape, list):
        raise SefariaError("unexpected shape of the Bavli")
    out = []
    for t in shape:
        lines = t.get("chapters") or []
        amudim = tuple(amud(i) for i, n in enumerate(lines) if isinstance(n, int) and n > 0)
        if t.get("title") and amudim:
            out.append(Tractate(t["title"], t.get("heTitle") or t["title"], t.get("section") or "", amudim))
    return out


class DafError(LookupError):
    """Sefaria has no openly licensed text of this daf."""


@dataclass
class Daf:
    ref: str
    tractate: Tractate
    chunks: list[Chunk]  # the Gemara: each line in Hebrew, and in English where an open one exists
    commentary: list[Chunk]  # Rashi and Tosafot, each comment under the line it is on
    skipped: list[Skipped] = field(default_factory=list)  # versions passed over for their license


class DafReader:
    """Reads a daf with Rashi and Tosafot from Sefaria. The versions are chosen as for a lookup: the
    first openly licensed one in each language, and the ones passed over are kept with the reason."""

    def __init__(self, sefaria: Texts, shas: Shas) -> None:
        self.sefaria = sefaria
        self.shas = shas

    def read(self, ref: str) -> Daf:
        """`ref` is an amud of the Shas ("Shabbat 21b"). Raises SefariaError (SefariaUnreachable if
        Sefaria cannot be reached) and DafError if no openly licensed Hebrew text exists."""
        tractate = self.shas.tractate_of(ref)
        if tractate is None:
            raise DafError(f"{ref} is not a daf of the Babylonian Talmud")
        skipped: list[Skipped] = []
        chunks = self._section(ref, skipped)
        if not any(c.language == "he" for c in chunks):
            raise DafError(f"Sefaria has no openly licensed Hebrew text of {ref}")
        commentary = [c for name in COMMENTARIES for c in self._section(f"{name} on {ref}", skipped)]
        return Daf(ref, tractate, chunks, commentary, skipped)

    def passage(self, ref: str) -> list[Chunk]:
        """One line of a daf ("Shabbat 21b:5") in each language it has; [] if the daf has no such
        line or the reference is not a line of a daf."""
        daf, _, line = ref.partition(":")
        if daf not in self.shas or not line.isdigit():
            return []
        return [c for c in self.read(daf).chunks if c.ref == ref]

    def passage_in_context(self, ref: str) -> list[Chunk]:
        """The amud a line stands in, with Rashi and Tosafot on that line (to explain the line); []
        where `passage` finds no such line."""
        daf, _, line = ref.partition(":")
        if daf not in self.shas or not line.isdigit():
            return []
        read = self.read(daf)
        if not any(c.ref == ref for c in read.chunks):
            return []
        on_it = tuple(f"{name} on {ref}:" for name in COMMENTARIES)
        return [*read.chunks, *(c for c in read.commentary if c.ref.startswith(on_it))]

    def _section(self, ref: str, skipped: list[Skipped]) -> list[Chunk]:
        data = self.sefaria.text(ref, ["hebrew", "english"])
        if "error" in data:  # Rashi or Tosafot on an amud they do not cover
            return []
        here = data.get("ref") or ref
        work = data.get("indexTitle") or ref.rpartition(" ")[0]
        section_ref = data.get("sectionRef") or here
        category = "Commentary" if "Commentary" in (data.get("categories") or []) else "Talmud"
        out: list[Chunk] = []
        for version in open_versions(self.sefaria, data, skipped):
            lang = language_of(version) or "he"
            n = 0
            for seg_ref, raw in units(version["text"], here):
                body = clean(raw) if isinstance(raw, str) else ""
                if not body or not (is_mostly_hebrew(body) if lang == "he" else is_mostly_latin(body)):
                    continue
                out.append(
                    Chunk(seg_ref, work, category, lang, version["versionTitle"], version["license"], body,
                          section_ref, n)
                )  # fmt: skip
                n += 1
        return out


def main() -> int:
    """Rebuilds shas.json from Sefaria (one request)."""
    shape = SefariaClient().shape("Bavli")
    tractates = tractates_from_shape(shape)
    rows = ",\n".join(json.dumps(t, ensure_ascii=False) for t in Shas(tractates).as_json())
    head = json.dumps("https://www.sefaria.org/api/shape/Bavli")
    SHAS_FILE.write_text(f'{{"source": {head},\n"tractates": [\n{rows}\n]}}\n', encoding="utf-8")
    print(f"{len(tractates)} tractates, {sum(len(t.amudim) for t in tractates)} amudim -> {SHAS_FILE}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
