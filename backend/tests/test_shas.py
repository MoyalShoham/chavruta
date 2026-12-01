"""Any daf of the Bavli: the list of tractates, and reading a daf from Sefaria in open versions."""

from __future__ import annotations

from typing import Any

import pytest

from chavruta.sefaria import SefariaUnreachable
from chavruta.shas import DafError, DafReader, Shas, Tractate, amud, tractates_from_shape

NC = "CC-BY-NC"


def version(lang: str, title: str, license: str, text: Any = None) -> dict[str, Any]:
    v = {"language": lang, "actualLanguage": lang, "versionTitle": title, "license": license}
    return v if text is None else {**v, "text": text}


GEMARA_HE = ["מתני׳ יציאות השבת שתים שהן ארבע", "גמ׳ תנן התם שבועות שתים שהן ארבע"]
AVAILABLE = [
    version("he", "William Davidson Edition - Vocalized Aramaic", NC),
    version("en", "William Davidson Edition - English", NC),
    version("he", "Wikisource Talmud Bavli", "CC-BY-SA"),
]


def daf_texts(ref: str, versions: list[str]) -> dict[str, Any]:
    """Shabbat 2a as Sefaria serves it: the default versions are not openly licensed, an open Hebrew
    one is available; Rashi and Tosafot are public domain, Tosafot on the second line only."""
    if ref == "Shabbat 2a" and versions == ["hebrew", "english"]:
        return {
            "ref": ref, "sectionRef": ref, "indexTitle": "Shabbat", "categories": ["Talmud", "Bavli"],
            # as the API sends them; the client keeps only that they have text (sefaria._trim_version)
            "versions": [{**AVAILABLE[0], "text": ["מנוקד"]}, {**AVAILABLE[1], "text": ["english"]}],
            "available_versions": AVAILABLE,
        }  # fmt: skip
    if ref == "Shabbat 2a" and versions == ["hebrew|Wikisource Talmud Bavli"]:
        return {
            "ref": ref, "sectionRef": ref, "indexTitle": "Shabbat", "categories": ["Talmud", "Bavli"],
            "versions": [version("he", "Wikisource Talmud Bavli", "CC-BY-SA", GEMARA_HE)],
            "available_versions": AVAILABLE,
        }  # fmt: skip
    commentary = {
        "Rashi on Shabbat 2a": [["יציאות השבת - הוצאות מרשות לרשות"], ["שבועות שתים - שבועת ביטוי"]],
        "Tosafot on Shabbat 2a": [[], ["שבועות שתים שהן ארבע - תימה"]],
    }
    if ref in commentary:
        work = ref.removesuffix(" 2a")
        v = version("he", "Vilna Edition", "Public Domain", commentary[ref])
        categories = ["Talmud", "Bavli", "Commentary"]
        return {"ref": ref, "sectionRef": ref, "indexTitle": work, "categories": categories,
                "versions": [v], "available_versions": [v]}  # fmt: skip
    return {"error": f"Could not find {ref}"}


class FakeTexts:
    def __init__(self, texts: Any = daf_texts, unreachable: bool = False) -> None:
        self.texts = texts
        self.unreachable = unreachable
        self.asked: list[tuple[str, list[str]]] = []

    def text(self, ref: str, versions: list[str]) -> dict[str, Any]:
        self.asked.append((ref, versions))
        if self.unreachable:
            raise SefariaUnreachable("Sefaria unreachable: ConnectError")
        result: dict[str, Any] = self.texts(ref, versions)
        return result


SMALL = Shas(
    [
        Tractate("Berakhot", "ברכות", "Seder Zeraim", ("2a", "2b", "64a")),
        Tractate("Shabbat", "שבת", "Seder Moed", ("2a", "2b")),
    ]
)


def test_amudim_count_from_1a() -> None:
    assert [amud(i) for i in (0, 1, 2, 3, 126)] == ["1a", "1b", "2a", "2b", "64a"]


def test_the_shape_of_the_bavli_becomes_tractates_without_the_empty_amudim() -> None:
    shape = [
        {"title": "Berakhot", "heTitle": "ברכות", "section": "Seder Zeraim", "chapters": [0, 0, 14, 19]},
        {"title": "Tamid", "heTitle": "תמיד", "section": "Seder Kodashim", "chapters": [0, 0, 0, 7, 0, 9]},
    ]
    assert tractates_from_shape(shape) == [
        Tractate("Berakhot", "ברכות", "Seder Zeraim", ("2a", "2b")),
        Tractate("Tamid", "תמיד", "Seder Kodashim", ("2b", "3b")),
    ]


def test_the_shipped_list_has_every_tractate_of_the_bavli() -> None:
    shas = Shas.load()
    assert len(shas.tractates) == 37
    berakhot = shas.by_title["Berakhot"]
    assert (berakhot.he_title, berakhot.amudim[0], berakhot.amudim[-1]) == ("ברכות", "2a", "64a")
    assert shas.tractates[-1].title == "Niddah" and shas.by_title["Tamid"].amudim[0] == "25b"


def test_a_whole_daf_opens_on_its_first_amud_and_anything_else_is_not_a_daf() -> None:
    assert SMALL.normalize("Shabbat 2") == "Shabbat 2a"  # the Daf Yomi calendar names a whole daf
    assert SMALL.normalize(" Shabbat  2b ") == "Shabbat 2b"
    assert SMALL.normalize("Shabbat 3a") is None
    assert SMALL.normalize("Genesis 1") is None
    assert SMALL.normalize("Shabbat 2a:4") is None


def test_the_next_amud_after_a_tractate_is_the_next_tractate() -> None:
    assert SMALL.neighbours("Berakhot 64a") == ("Berakhot 2b", "Shabbat 2a")
    assert SMALL.neighbours("Berakhot 2a") == (None, "Berakhot 2b")
    assert SMALL.neighbours("Shabbat 2b") == ("Shabbat 2a", None)
    assert SMALL.neighbours("Genesis 1") == (None, None)


def test_a_daf_is_read_in_open_versions_only_with_rashi_and_tosafot() -> None:
    s = FakeTexts()
    daf = DafReader(s, SMALL).read("Shabbat 2a")
    assert [(c.ref, c.version, c.license) for c in daf.chunks] == [
        ("Shabbat 2a:1", "Wikisource Talmud Bavli", "CC-BY-SA"),
        ("Shabbat 2a:2", "Wikisource Talmud Bavli", "CC-BY-SA"),
    ]
    assert {(x.version, x.license) for x in daf.skipped} == {
        ("William Davidson Edition - Vocalized Aramaic", NC),
        ("William Davidson Edition - English", NC),
    }
    assert [c.ref for c in daf.commentary] == [
        "Rashi on Shabbat 2a:1:1",
        "Rashi on Shabbat 2a:2:1",
        "Tosafot on Shabbat 2a:2:1",
    ]
    assert {c.license for c in daf.commentary} == {"Public Domain"}
    # the closed text is never asked for by name: only the defaults, then the open alternative
    assert ("Shabbat 2a", ["hebrew|Wikisource Talmud Bavli"]) in s.asked
    assert not any("William Davidson" in v for _, vs in s.asked for v in vs)


def test_a_daf_with_no_open_hebrew_is_an_error_not_an_empty_page() -> None:
    def closed(ref: str, versions: list[str]) -> dict[str, Any]:
        v = {**AVAILABLE[0], "hasText": True}
        return {"ref": ref, "sectionRef": ref, "indexTitle": "Shabbat", "categories": ["Talmud", "Bavli"],
                "versions": [v], "available_versions": [AVAILABLE[0]]}  # fmt: skip

    with pytest.raises(DafError):
        DafReader(FakeTexts(closed), SMALL).read("Shabbat 2a")
    with pytest.raises(DafError):
        DafReader(FakeTexts(), SMALL).read("Genesis 1")


def test_one_line_of_a_daf_for_chavruta_mode() -> None:
    reader = DafReader(FakeTexts(), SMALL)
    assert [c.text for c in reader.passage("Shabbat 2a:2")] == [GEMARA_HE[1]]
    assert reader.passage("Shabbat 2a:9") == []
    assert reader.passage("Genesis 1:1") == []
    assert reader.passage("Shabbat 2a") == []


def test_sefaria_unreachable_is_raised_for_the_caller() -> None:
    with pytest.raises(SefariaUnreachable):
        DafReader(FakeTexts(unreachable=True), SMALL).read("Shabbat 2a")
