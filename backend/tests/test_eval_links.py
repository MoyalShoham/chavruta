"""The benchmark from Sefaria's links: how its questions are built, and that the committed gold
names only places the library holds."""

from __future__ import annotations

from chavruta import eval_links as el
from chavruta.evaluation import Question, Ranking, score_rankings

LIBRARY = {
    "Berakhot 2a:1",
    "Berakhot 2a:2",
    "Berakhot 3b:4",
    "Berakhot 10b:37",
    "Berakhot 10b:38",
    "Shulchan Arukh, Orach Chayim 235:1",
    "Mishneh Torah, Reading the Shema 1:9",
    "Mishnah Berakhot 1:1",
}


def test_a_link_is_a_question_from_each_line_of_berakhot_it_joins() -> None:
    em = "ein mishpat / ner mitsvah"
    rows = [
        ["Berakhot 2a:1", "Shulchan Arukh, Orach Chayim 235:1", em, "Berakhot", "x"],
        [
            "Mishneh Torah, Reading the Shema 1:9",
            "Berakhot 2a:1",
            "ein mishpat / ner mitsvah",
            "x",
            "Berakhot",
        ],
        ["Berakhot 2a:2", "Berakhot 3b:4", "mesorat hashas", "Berakhot", "Berakhot"],
        ["Berakhot 10b:37-38", "Mishnah Berakhot 1:1", "mishnah in talmud", "Berakhot", "Mishnah Berakhot"],
        ["Berakhot 2a:1", "Rashi on Berakhot 2a:1:1", "commentary", "Berakhot", "Rashi on Berakhot"],
        ["Berakhot 2a:1", "Shulchan Arukh, Orach Chayim 300:1", "ein mishpat", "Berakhot", "x"],  # not held
    ]
    gold = {g["id"]: g for g in el.build_gold(rows, LIBRARY)}
    assert gold["ein_mishpat:Berakhot 2a:1"]["gold"] == [
        "Mishneh Torah, Reading the Shema 1:9",
        "Shulchan Arukh, Orach Chayim 235:1",
    ]
    assert gold["mesorat_hashas:Berakhot 2a:2"]["gold"] == ["Berakhot 3b:4"]
    assert gold["mesorat_hashas:Berakhot 3b:4"]["gold"] == ["Berakhot 2a:2"]  # both ways
    assert {gold[f"mishnah:Berakhot 10b:{n}"]["gold"][0] for n in (37, 38)} == {"Mishnah Berakhot 1:1"}
    assert gold["ein_mishpat:Berakhot 2a:1"]["split"] == "holdout"
    assert gold["mesorat_hashas:Berakhot 3b:4"]["split"] == "dev"
    assert len(gold) == 5


def test_a_whole_daf_or_a_long_range_is_not_a_line() -> None:
    assert el.lines_of("Berakhot 11") == []
    assert el.lines_of("Berakhot 10b:1-40") == []
    assert el.lines_of("Shabbat 2a:1") == []


def test_the_line_itself_and_its_commentary_are_not_counted() -> None:
    hits = [
        "Berakhot 2a:1",
        "Rashi on Berakhot 2a:1:1",
        "Berakhot 2a:10",
        "Tosafot on Berakhot 2a:1:2",
        "X 1",
    ]
    assert el.rank(hits, "Berakhot 2a:1") == [2, 4]
    q = Question("t", "dev", "he", "ein_mishpat", "", ("X 1",))
    scored = score_rankings([q], {"t": Ranking("t", ("Berakhot 2a:10", "X 1"), 0.0)})
    assert scored["all"]["mrr@10"] == 0.5


def test_the_committed_gold_names_only_places_the_library_holds() -> None:
    refs = sorted({c.ref for c in el.load_corpus()})
    gold = el.load_gold()
    assert len(gold) > 500
    for g in gold:
        assert g["ref"] in refs, g["id"]
        for t in g["gold"]:
            assert el._held(t, refs), (g["id"], t)
