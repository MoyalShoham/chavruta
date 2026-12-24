"""The dictionary: open lexicons only, their license read from Sefaria, definitions as plain runs."""

from __future__ import annotations

import json
import urllib.parse
from pathlib import Path
from typing import Any

import httpx2
import pytest

from chavruta import dictionary
from chavruta.sefaria import SefariaClient, SefariaError

WORDS = json.loads((Path(__file__).parent / "fixtures" / "words-amar.json").read_text(encoding="utf-8"))
VERSIONS = {
    "Jastrow": [{"versionTitle": "London, Luzac, 1903", "language": "en", "license": "Public Domain"}],
    "BDB Aramaic": [
        {
            "versionTitle": "Brown, Driver & Briggs lexicon, Oxford, 1906",
            "language": "en",
            "license": "Public Domain",
        }
    ],
    "Klein Dictionary": [
        {"versionTitle": "Carta Jerusalem; 1st edition, 1987", "language": "en", "license": "CC-BY-NC"}
    ],
}


def sefaria_words(request: httpx2.Request) -> httpx2.Response:
    path = urllib.parse.unquote(request.url.path)
    if "/words/" in path:
        return httpx2.Response(200, json=WORDS if path.endswith("/אמר") else [])
    if "/texts/versions/" in path:
        return httpx2.Response(200, json=VERSIONS.get(path.rsplit("/", 1)[1], []))
    return httpx2.Response(404, json={})


def client(handler: Any = sefaria_words, cache: Path | None = None) -> SefariaClient:
    return SefariaClient(
        client=httpx2.Client(transport=httpx2.MockTransport(handler)), min_interval=0, cache_dir=cache
    )


def test_only_open_lexicons_are_shown_jastrow_first_and_the_others_are_named_with_their_license() -> None:
    found = dictionary.lookup(client(), "אָמַר", "Berakhot 2a:1")
    assert found["letters"] == "אמר"
    assert [e["lexicon"] for e in found["entries"]] == ["Jastrow Dictionary", "BDB Aramaic Dictionary"]
    assert {e["license"] for e in found["entries"]} == {"Public Domain"}
    assert {(x["lexicon"], x["license"]) for x in found["skipped"]} == {
        ("Klein Dictionary", "CC-BY-NC"),
        ("BDB Augmented Strong", "unknown"),
    }


def test_a_definition_is_plain_runs_with_its_refs_never_markup() -> None:
    jastrow = dictionary.lookup(client(), "אמר", "Berakhot 2a:1")["entries"][0]
    first, nested_head, nested = jastrow["senses"]
    assert first["runs"] == [
        {"text": "to say", "i": True},
        {"text": ", "},
        {"text": "Ber. 2ᵃ", "ref": "Berakhot 2a:1"},
        {"text": ".—& c."},
    ]
    assert nested_head == {"depth": 0, "grammar": "Hif."}
    assert nested == {"depth": 1, "number": "2", "runs": [{"text": "to declare", "i": True}]}
    assert "<" not in json.dumps(jastrow)


def cached_words(directory: Path) -> list[Any]:
    """The dictionary answers on disk: lists of entries, not Sefaria's lists of versions."""
    kept = [json.loads(p.read_text(encoding="utf-8")) for p in directory.glob("*.json")]
    return [k for k in kept if not (isinstance(k, list) and k and "versionTitle" in k[0])]


def with_versions(versions: dict[str, Any]) -> Any:
    def handler(request: httpx2.Request) -> httpx2.Response:
        path = urllib.parse.unquote(request.url.path)
        if "/texts/versions/" in path:
            return httpx2.Response(200, json=versions.get(path.rsplit("/", 1)[1], []))
        return sefaria_words(request)

    return handler


def test_a_closed_lexicon_is_never_cached_with_anything_but_its_name(tmp_path: Path) -> None:
    dictionary.lookup(client(cache=tmp_path), "אמר", "Berakhot 2a:1")
    (words,) = cached_words(tmp_path)
    assert [e for e in words if e["lexicon"] not in dictionary.CANDIDATES] == [
        {"lexicon": "Klein Dictionary"},
        {"lexicon": "BDB Augmented Strong"},
    ]
    assert "PLACEHOLDER" not in "".join(p.read_text(encoding="utf-8") for p in tmp_path.iterdir())
    assert [e["headword"] for e in words if "senses" in e] == ["אָמַר I", "אֲמַר"]


def test_a_candidate_is_cached_with_its_text_only_when_its_license_is_open(tmp_path: Path) -> None:
    closed = {**VERSIONS, "Jastrow": [{"versionTitle": "London, Luzac, 1903", "license": "CC-BY-NC"}]}
    first = dictionary.lookup(client(with_versions(closed), tmp_path), "אמר", "Berakhot 2a:1")
    assert "to declare" not in "".join(p.read_text(encoding="utf-8") for p in tmp_path.iterdir())
    assert {"lexicon": "Jastrow Dictionary", "license": "CC-BY-NC"} in first["skipped"]
    # and from the cache it says the same
    assert dictionary.lookup(client(with_versions(closed), tmp_path), "אמר", "Berakhot 2a:1") == first


def test_nothing_is_cached_while_a_license_cannot_be_read(tmp_path: Path) -> None:
    half = dictionary.lookup(client(licenses_down_for("BDB Aramaic"), tmp_path), "אמר", "Berakhot 2a:1")
    assert [e["lexicon"] for e in half["entries"]] == ["Jastrow Dictionary"]
    assert cached_words(tmp_path) == []
    whole = dictionary.lookup(client(cache=tmp_path), "אמר", "Berakhot 2a:1")
    assert [e["lexicon"] for e in whole["entries"]] == ["Jastrow Dictionary", "BDB Aramaic Dictionary"]


def test_a_lexicon_whose_license_turns_closed_is_not_shown() -> None:
    closed = {**VERSIONS, "Jastrow": [{"versionTitle": "London, Luzac, 1903", "license": "CC-BY-NC"}]}
    found = dictionary.lookup(client(with_versions(closed)), "אמר", "Berakhot 2a:1")
    assert [e["lexicon"] for e in found["entries"]] == ["BDB Aramaic Dictionary"]
    assert {"lexicon": "Jastrow Dictionary", "license": "CC-BY-NC"} in found["skipped"]


def answering(status: int, body: Any) -> Any:
    return lambda request: httpx2.Response(status, json=body)


NO_ENTRY = {"error": "No information found for given word."}


@pytest.mark.parametrize("body", [[], NO_ENTRY])
def test_a_word_no_lexicon_has_is_an_empty_answer(body: Any, tmp_path: Path) -> None:
    found = dictionary.lookup(client(answering(200, body), tmp_path), "דְּקָא", "Berakhot 2a:1")
    assert found["entries"] == [] and found["skipped"] == []
    assert cached_words(tmp_path) == [[]]  # asked once: the next lookup does not reach Sefaria
    assert dictionary.lookup(client(answering(500, {}), tmp_path), "דְּקָא", "Berakhot 2a:1") == found


@pytest.mark.parametrize(
    ("status", "body"),
    [
        (404, {"error": "no such page"}),
        (404, []),
        (200, {"error": "Could not find ref"}),
        (200, {"error": {"code": 1}}),
        (200, {"detail": "maintenance"}),
        (200, "maintenance"),
    ],
)
def test_an_error_from_sefaria_is_never_kept_as_a_word_with_no_entry(
    status: int, body: Any, tmp_path: Path
) -> None:
    with pytest.raises(SefariaError):
        dictionary.lookup(client(answering(status, body), tmp_path), "אמר", "Berakhot 2a:1")
    assert list(tmp_path.iterdir()) == []
    assert dictionary.lookup(client(cache=tmp_path), "אמר", "Berakhot 2a:1")["entries"]


def test_an_error_kept_by_an_older_version_is_asked_again(tmp_path: Path) -> None:
    dictionary.lookup(client(cache=tmp_path), "אמר", "Berakhot 2a:1")
    for path in tmp_path.iterdir():
        if "lexicon" in path.read_text(encoding="utf-8"):
            path.write_text(json.dumps({"error": "not found (404)"}), encoding="utf-8")
    assert dictionary.lookup(client(cache=tmp_path), "אמר", "Berakhot 2a:1")["entries"]


@pytest.mark.parametrize(
    "word", ["word", "אמר<script>", "", "א" * 41, "שמע ישראל", "את־יום", "אמר׃", "ְ", "״"]
)
def test_only_a_hebrew_word_is_looked_up(word: str) -> None:
    with pytest.raises(dictionary.WordError):
        dictionary.lookup(client(), word, "Berakhot 2a:1")


def test_niqqud_is_dropped_before_the_lookup() -> None:
    assert dictionary.bare("וְאָמַר") == "ואמר"
    assert dictionary.bare("\ufb2aמע") == "שמע"  # one character that is a letter with its dot


@pytest.mark.parametrize("word", ['א"ל', "ר'", "גמ׳", "ל״ז", "מתני׳"])
def test_an_abbreviation_is_never_looked_up_as_the_word_its_letters_spell(word: str) -> None:
    def never(request: httpx2.Request) -> httpx2.Response:
        raise AssertionError(f"asked Sefaria for {request.url}")

    found = dictionary.lookup(client(never), word, "Berakhot 2a:1")
    assert found["abbreviation"] is True and found["entries"] == []


def test_a_whole_word_is_not_an_abbreviation() -> None:
    assert dictionary.lookup(client(), "אָמַר", "Berakhot 2a:1")["abbreviation"] is False


def test_sefaria_down_is_an_error_the_api_turns_into_a_502() -> None:
    def down(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("refused", request=request)

    with pytest.raises(SefariaError):
        dictionary.lookup(client(down), "אמר", "Berakhot 2a:1")


def licenses_down_for(*indexes: str) -> Any:
    def handler(request: httpx2.Request) -> httpx2.Response:
        path = urllib.parse.unquote(request.url.path)
        if "/texts/versions/" in path and path.rsplit("/", 1)[1] in indexes:
            raise httpx2.ConnectError("refused", request=request)
        return sefaria_words(request)

    return handler


def test_one_license_that_cannot_be_read_does_not_hide_the_other_lexicons() -> None:
    down = licenses_down_for("Klein Dictionary", "BDB Aramaic")
    found = dictionary.lookup(client(down), "אמר", "Berakhot 2a:1")
    assert [e["lexicon"] for e in found["entries"]] == ["Jastrow Dictionary"]
    assert {"lexicon": "BDB Aramaic Dictionary", "license": "unknown"} in found["skipped"]


def test_with_no_license_to_be_read_it_is_an_error_not_a_word_without_an_entry() -> None:
    with pytest.raises(SefariaError):
        dictionary.lookup(client(licenses_down_for("Jastrow", "BDB Aramaic")), "אמר", "Berakhot 2a:1")
