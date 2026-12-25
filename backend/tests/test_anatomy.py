"""The anatomy of an amud written by the model: checked against the text, asked once more when the
check fails, stored once and shared."""

from __future__ import annotations

import json
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import anthropic
import httpx2
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, sessionmaker

from chavruta import anatomy as anatomy_module
from chavruta import services
from chavruta.anatomy import (
    SCHEMA,
    Amud,
    AnatomyError,
    _parse,
    amud_of,
    check,
    decide,
    request,
    shape,
    write,
)
from chavruta.corpus import Chunk
from chavruta.db import AnatomyReport, AnatomyRow, User, now
from chavruta.llm import AnthropicLLM, Mode, RecordingLLM
from tests.test_api import ADMIN_PW, H, build, sign_in, until_one_waits_for_a_lock
from tests.test_shas import GEMARA_HE

AMUD = Amud(
    ref="Shabbat 2a",
    lines={1: GEMARA_HE[0], 2: GEMARA_HE[1]},
    english={},
    rashi={"1:1": "יציאות השבת - הוצאות מרשות לרשות", "2:1": "שבועות שתים - שבועת ביטוי"},
    tosafot={"2:1": "שבועות שתים שהן ארבע - תימה"},
)


def good() -> dict[str, Any]:
    return {
        "title": "שתים שהן ארבע",
        "lede": "המשנה מונה את יציאות השבת, והגמרא משווה למשנה בשבועות.",
        "lane_a": "המשנה",
        "lane_b": "ההשוואה",
        "parts": [{"lines": [1, 2], "name": "יציאות השבת", "sub": "פתיחת המסכת", "text": "המשנה והגמרא."}],
        "focus": 0,
        "steps": [
            {
                "line": 1,
                "mark": "יציאות השבת שתים שהן ארבע",
                "lane": "c",
                "kind": "משנה",
                "who": "המשנה",
                "title": "שתים שהן ארבע",
                "short": "יציאות השבת",
                "gloss": "המשנה מונה הוצאות מרשות לרשות.",
                "rashi": ["1:1"],
                "tosafot": [],
                "run": {"opinion": "mishnah", "values": [{"input": "place", "value": 1}]},
            },
            {
                "line": 2,
                "mark": "תנן התם שבועות שתים שהן ארבע",
                "lane": "b",
                "kind": "שאלה",
                "who": "הגמרא",
                "title": "ומה בשבועות?",
                "short": "תנן התם",
                "gloss": "הגמרא מביאה משנה דומה במסכת שבועות.",
                "rashi": ["2:1"],
                "tosafot": ["2:1"],
                "run": {"opinion": "", "values": []},
            },
        ],
        "caveats": [],
        "machine": machine(),
    }


def machine() -> dict[str, Any]:
    return {
        "fits": True,
        "title": "מכונת ההוצאה",
        "hint": "שנו את המקום",
        "token": "scroll",
        "source": "חפץ ביד",
        "head_label": "הדין",
        "outcome_a": "חייב",
        "outcome_b": "פטור",
        "inputs": [
            {"id": "place", "label": "מאיפה", "kind": "choice", "options": ["רשות היחיד", "רשות הרבים"]},
            {"id": "whole", "label": "עשה את כל המלאכה", "kind": "toggle", "options": ["לא", "כן"]},
        ],
        "opinions": [
            {
                "id": "mishnah",
                "who": "המשנה",
                "sub": "שתים שהן ארבע",
                "line": 1,
                "station": {"kind": "selector", "input": "place", "at": 0, "label": "שער הרשויות"},
                "rules": [
                    {
                        "when": [{"input": "whole", "cmp": "eq", "value": 1}],
                        "outcome": "a",
                        "head": "חייב",
                        "src": "נאמר בשורה 1",
                    },
                    {"when": [], "outcome": "b", "head": "פטור", "src": "משתמע משורה 1"},
                ],
            },
            {
                "id": "gemara",
                "who": "הגמרא",
                "sub": "כמו בשבועות",
                "line": 2,
                "station": {"kind": "always", "input": "", "at": 0, "label": "השוואה"},
                "rules": [{"when": [], "outcome": "b", "head": "פטור", "src": "הדף לא אומר"}],
            },
        ],
    }


def reply(data: Any, stop: str = "end_turn") -> dict[str, Any]:
    return {
        "stop_reason": stop,
        "content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False)}],
        "usage": {"input_tokens": 1000, "output_tokens": 300},
    }


class Scripted:
    def __init__(self, *responses: dict[str, Any]) -> None:
        self.responses = list(responses)
        self.requests: list[dict[str, Any]] = []

    def create(self, request: dict[str, Any]) -> dict[str, Any]:
        self.requests.append(request)
        return self.responses.pop(0)


def test_the_amud_is_sent_numbered_with_its_commentary_by_id() -> None:
    chunks = [
        Chunk("Shabbat 2a:1", "Shabbat", "Talmud", "he", "v", "CC-BY-SA", GEMARA_HE[0], "Shabbat 2a", 0),
        Chunk("Shabbat 2a:2", "Shabbat", "Talmud", "he", "v", "CC-BY-SA", GEMARA_HE[1], "Shabbat 2a", 1),
    ]
    notes = [
        Chunk("Rashi on Shabbat 2a:1:1", "Rashi on Shabbat", "Commentary", "he", "v", "PD", "רש", "x", 0),
        Chunk(
            "Tosafot on Shabbat 2a:2:1", "Tosafot on Shabbat", "Commentary", "he", "v", "PD", "תוס", "x", 0
        ),
        Chunk("Rashi on Shabbat 2a:1:1", "Rashi on Shabbat", "Commentary", "en", "v", "PD", "en", "x", 0),
    ]
    amud = amud_of("Shabbat 2a", chunks, notes)
    assert amud.lines == {1: GEMARA_HE[0], 2: GEMARA_HE[1]}
    assert amud.rashi == {"1:1": "רש"} and amud.tosafot == {"2:1": "תוס"}
    sent = request(amud)["messages"][0]["content"]
    assert f"[2] {GEMARA_HE[1]}" in sent and "[1:1] רש" in sent and "[2:1] תוס" in sent


def test_the_schema_goes_in_the_prompt_not_to_the_grammar() -> None:
    # The API refuses to compile the schema with the machine in it ("the compiled grammar is too
    # large"), so the shape is asked for in the prompt and checked in code.
    r = request(AMUD)
    assert "format" not in r["output_config"]
    assert '"outcome_a"' in r["system"] and '"lane_a"' in r["system"]


def test_the_shape_is_checked_key_by_key() -> None:
    assert shape(good(), SCHEMA) == []
    bad = good()
    del bad["lede"]
    bad["extra"] = 1
    bad["focus"] = True  # a boolean is not an index
    bad["steps"][0]["lane"] = "d"
    bad["machine"]["opinions"][0]["rules"][0]["when"][0]["value"] = "1"
    problems = check(bad, AMUD)
    assert "the answer has no `lede`" in problems
    assert "the answer has `extra`, which is not in the schema" in problems
    assert "`focus` must be a JSON integer" in problems
    assert any(p.startswith("`steps`[0].lane must be one of a, b, c") for p in problems)
    assert "`machine`.opinions[0].rules[0].when[0].value must be a JSON integer" in problems
    assert check([], AMUD) == ["the answer must be a JSON object"]  # type: ignore[arg-type]


def test_the_answer_is_read_also_inside_a_code_fence() -> None:
    assert _parse('```json\n{"a": 1}\n```') == {"a": 1}
    assert _parse("no json here") is None and _parse("[1, 2]") is None


def test_the_check_measures_the_map_against_the_text() -> None:
    assert check(good(), AMUD) == []
    bad = good()
    bad["steps"][0]["mark"] = "יציאות השבת שלש"  # not in the line
    bad["steps"][1]["rashi"] = ["2:9"]  # no such comment
    bad["parts"] = [{"lines": [2], "name": "x", "sub": "", "text": "x"}]  # line 1 left out
    problems = check(bad, AMUD)
    assert any("mark is not in line 1" in p for p in problems)
    assert any("no rashi comment with id 2:9" in p for p in problems)
    assert any("cover lines [1, 2]" in p for p in problems)


def test_the_machine_is_checked_rule_by_rule_and_state_by_state() -> None:
    bad = good()
    m = bad["machine"]
    m["opinions"][0]["rules"][0]["when"][0]["input"] = "size"  # no such input
    m["opinions"][1]["rules"] = [
        {"when": [{"input": "place", "cmp": "eq", "value": 0}], "outcome": "a", "head": "x", "src": "x"}
    ]
    m["opinions"][0]["station"] = {
        "kind": "threshold",
        "input": "place",
        "at": 1,
        "label": "x",
    }  # not a scale
    bad["steps"][1]["run"] = {"opinion": "rava", "values": [{"input": "whole", "value": 2}]}
    problems = check(bad, AMUD)
    assert any("names no input 'size'" in p for p in problems)
    assert any("gemara: the last rule must have no conditions" in p for p in problems)
    assert any("threshold station tests a scale input" in p for p in problems)
    assert any("no opinion 'rava'" in p for p in problems)
    assert any("value 2 is not an option of whole" in p for p in problems)


def test_a_sugya_with_no_criterion_has_no_machine_to_check() -> None:
    data = good()
    data["machine"] = {**machine(), "fits": False, "inputs": [], "opinions": [], "title": ""}
    assert check(data, AMUD) == []


def test_the_first_rule_that_holds_decides() -> None:
    mishnah = machine()["opinions"][0]
    assert (decide(mishnah, {"place": 1, "whole": 1}) or {}).get("head") == "חייב"
    assert (decide(mishnah, {"place": 1, "whole": 0}) or {}).get("head") == "פטור"


def test_a_map_that_fails_the_check_is_asked_for_once_more_with_the_problems() -> None:
    bad = good()
    bad["steps"][0]["mark"] = "יציאות השבת שלש"
    llm = Scripted(reply(bad), reply(good()))
    written = write(llm, AMUD)
    assert written.data == good() and written.attempts == 2
    assert written.input_tokens == 2000 and written.output_tokens == 600
    second = llm.requests[1]["messages"]
    assert second[1]["role"] == "assistant" and "mark is not in line 1" in second[2]["content"]


def test_a_second_failure_shows_nothing() -> None:
    bad = good()
    bad["steps"][1]["line"] = 7
    with pytest.raises(AnatomyError):
        write(Scripted(reply(bad), reply(bad)), AMUD)
    with pytest.raises(AnatomyError):
        write(Scripted(reply({}, stop="refusal")), AMUD)


class AnatomyLLM:
    """Answers anatomy requests with a map of Shabbat 2a, counting them."""

    def __init__(self) -> None:
        self.calls = 0

    def create(self, request: dict[str, Any]) -> dict[str, Any]:
        self.calls += 1
        return reply(good())


@pytest.fixture
def no_anatomies(loaded: sessionmaker[Session]) -> None:
    with loaded() as s:
        s.execute(delete(AnatomyReport))
        s.execute(delete(AnatomyRow))
        s.commit()


@pytest.fixture
def make(loaded: sessionmaker[Session]) -> Callable[[Any], TestClient]:
    return lambda llm: build(loaded, llm)


@pytest.mark.usefixtures("no_anatomies")
def test_an_anatomy_is_written_once_and_shared(make: Callable[[Any], TestClient]) -> None:
    llm = AnatomyLLM()
    client = make(llm)
    sign_in(client)
    assert client.get("/api/anatomy", params={"ref": "Shabbat 2a"}).status_code == 404
    first = client.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    assert first.status_code == 200, first.text
    assert first.json()["anatomy"]["steps"][1]["mark"] == "תנן התם שבועות שתים שהן ארבע"
    again = client.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    assert again.json() == first.json() and llm.calls == 1
    assert client.get("/api/anatomy", params={"ref": "Shabbat 2a"}).json() == first.json()


def test_an_anatomy_is_only_for_an_amud_of_the_bavli(make: Callable[[Any], TestClient]) -> None:
    client = make(AnatomyLLM())
    sign_in(client)
    r = client.post("/api/anatomy", json={"ref": "Genesis 1"}, headers=H)
    assert r.status_code == 422


@pytest.mark.usefixtures("no_anatomies")
def test_without_a_key_a_new_anatomy_gets_a_clear_503(
    make: Callable[[Any], TestClient], tmp_path: Path
) -> None:
    client = make(RecordingLLM(tmp_path, Mode.REPLAY))
    sign_in(client)
    r = client.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    assert r.status_code == 503 and "API key" in r.json()["detail"]


class DownLLM:
    def create(self, request: dict[str, Any]) -> dict[str, Any]:
        raise anthropic.APIConnectionError(request=httpx2.Request("POST", "https://api.anthropic.com"))


@pytest.mark.usefixtures("no_anatomies")
def test_an_error_of_the_api_is_a_clear_502_not_a_500(make: Callable[[Any], TestClient]) -> None:
    client = make(DownLLM())
    sign_in(client)
    r = client.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    assert r.status_code == 502 and "Claude's API did not write the anatomy" in r.json()["detail"]


def grammar_limit_api() -> AnthropicLLM:
    """Claude's API behind the real SDK, as it answered the anatomy request: a JSON schema as deep as
    the machine's is refused with a 400, and a plain request gets the map, in a code fence."""

    def handle(req: httpx2.Request) -> httpx2.Response:
        body = json.loads(req.content)
        if "format" in body.get("output_config", {}):
            error = {"type": "invalid_request_error", "message": "The compiled grammar is too large"}
            return httpx2.Response(400, json={"type": "error", "error": error})
        text = "```json\n" + json.dumps(good(), ensure_ascii=False) + "\n```"
        return httpx2.Response(
            200,
            json={
                "id": "msg_test",
                "type": "message",
                "role": "assistant",
                "model": body["model"],
                "content": [{"type": "text", "text": text}],
                "stop_reason": "end_turn",
                "stop_sequence": None,
                "usage": {"input_tokens": 1000, "output_tokens": 300},
            },
        )

    llm = AnthropicLLM.__new__(AnthropicLLM)
    llm.client = anthropic.Anthropic(
        api_key="test",
        max_retries=0,
        timeout=120.0,  # as AnthropicLLM sets it
        http_client=httpx2.Client(transport=httpx2.MockTransport(handle)),
    )
    return llm


@pytest.mark.usefixtures("no_anatomies")
def test_a_new_anatomy_is_written_where_the_api_refuses_a_deep_schema(
    make: Callable[[Any], TestClient],
) -> None:
    # The 500 of a new anatomy: the API refused to compile the schema sent as `output_config.format`.
    client = make(grammar_limit_api())
    sign_in(client)
    r = client.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    assert r.status_code == 200, r.text
    assert r.json()["anatomy"]["title"] == good()["title"]
    assert client.get("/api/anatomy", params={"ref": "Shabbat 2a"}).status_code == 200


# ---- review: a draft until an admin checks it; corrections are kept ----------------------------------


@pytest.mark.usefixtures("no_anatomies")
def test_a_written_anatomy_is_a_draft_until_an_admin_reviews_it(
    make: Callable[[Any], TestClient], loaded: sessionmaker[Session]
) -> None:
    learner = make(AnatomyLLM())
    sign_in(learner)
    first = learner.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H).json()
    assert first["status"] == "draft" and first["reviewed_by"] is None and "reports" not in first
    review = {"ref": "Shabbat 2a", "status": "reviewed"}
    assert learner.post("/api/anatomy/review", json=review, headers=H).status_code == 403

    report = {"ref": "Shabbat 2a", "step": 1, "body": "נראה לי שההסבר לא מתאים לשורה"}
    assert learner.post("/api/anatomy/reports", json=report, headers=H).status_code == 201
    bad = {**report, "step": 99}
    assert learner.post("/api/anatomy/reports", json=bad, headers=H).status_code == 422

    admin = make(AnatomyLLM())
    sign_in(admin, "admin", ADMIN_PW)
    seen = admin.get("/api/anatomy", params={"ref": "Shabbat 2a"}).json()
    assert [r["body"] for r in seen["reports"]] == [report["body"]] and seen["reports"][0]["step"] == 1
    reviewed = admin.post("/api/anatomy/review", json=review, headers=H).json()
    assert reviewed["status"] == "reviewed" and reviewed["reviewed_by"]
    rid = seen["reports"][0]["id"]
    assert admin.post(f"/api/anatomy/reports/{rid}/resolve", headers=H).status_code == 204
    assert admin.get("/api/anatomy", params={"ref": "Shabbat 2a"}).json()["reports"] == []
    assert learner.get("/api/anatomy", params={"ref": "Shabbat 2a"}).json()["status"] == "reviewed"


@pytest.mark.usefixtures("no_anatomies")
def test_an_admin_corrects_a_step_and_the_correction_is_logged(
    make: Callable[[Any], TestClient], loaded: sessionmaker[Session]
) -> None:
    learner = make(AnatomyLLM())
    sign_in(learner)
    learner.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    fix = {"ref": "Shabbat 2a", "step": 1, "field": "gloss", "value": "הסבר מתוקן"}
    assert learner.put("/api/anatomy/steps", json=fix, headers=H).status_code == 403
    admin = make(AnatomyLLM())
    sign_in(admin, "admin", ADMIN_PW)
    fixed = admin.put("/api/anatomy/steps", json=fix, headers=H).json()
    assert fixed["anatomy"]["steps"][1]["gloss"] == fix["value"] and fixed["corrections"] == 1
    mark = {**fix, "field": "mark"}
    assert admin.put("/api/anatomy/steps", json=mark, headers=H).status_code == 422  # the quoted words stay
    with loaded() as s:
        row = s.scalars(select(AnatomyRow)).one()
        assert row.corrections[0]["field"] == "gloss" and row.corrections[0]["before"] != fix["value"]


@pytest.mark.usefixtures("no_anatomies")
def test_a_reviewed_anatomy_outlives_a_new_prompt_version(
    make: Callable[[Any], TestClient], loaded: sessionmaker[Session], monkeypatch: pytest.MonkeyPatch
) -> None:
    llm = AnatomyLLM()
    admin = make(llm)
    sign_in(admin, "admin", ADMIN_PW)
    admin.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    admin.post("/api/anatomy/review", json={"ref": "Shabbat 2a", "status": "reviewed"}, headers=H)
    monkeypatch.setattr("chavruta.anatomy.PROMPT_VERSION", anatomy_module.PROMPT_VERSION + 1)
    again = admin.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H).json()
    assert again["status"] == "reviewed" and llm.calls == 1  # not written again by the new prompt


@pytest.mark.usefixtures("no_anatomies")
def test_a_corrected_draft_is_not_replaced_by_a_new_prompt_version(
    make: Callable[[Any], TestClient], loaded: sessionmaker[Session], monkeypatch: pytest.MonkeyPatch
) -> None:
    llm = AnatomyLLM()
    admin = make(llm)
    sign_in(admin, "admin", ADMIN_PW)
    admin.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    monkeypatch.setattr("chavruta.anatomy.PROMPT_VERSION", anatomy_module.PROMPT_VERSION + 1)
    # no one worked on it yet: the new prompt may write its own
    assert admin.get("/api/anatomy", params={"ref": "Shabbat 2a"}).status_code == 404
    monkeypatch.setattr("chavruta.anatomy.PROMPT_VERSION", anatomy_module.PROMPT_VERSION - 1)
    fix = {"ref": "Shabbat 2a", "step": 0, "field": "title", "value": "כותרת מתוקנת"}
    assert admin.put("/api/anatomy/steps", json=fix, headers=H).status_code == 200
    monkeypatch.setattr("chavruta.anatomy.PROMPT_VERSION", anatomy_module.PROMPT_VERSION + 1)
    again = admin.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H).json()
    assert again["anatomy"]["steps"][0]["title"] == fix["value"] and again["status"] == "draft"
    assert llm.calls == 1  # not written again, so no person's work is hidden


@pytest.mark.usefixtures("no_anatomies")
def test_the_admin_sees_every_open_report_and_a_learner_none(
    make: Callable[[Any], TestClient], loaded: sessionmaker[Session], monkeypatch: pytest.MonkeyPatch
) -> None:
    learner = make(AnatomyLLM())
    sign_in(learner)
    report = {"ref": "Shabbat 2a", "step": 1, "body": "חסר כאן הסבר"}
    # nothing to report on before it is written
    assert learner.post("/api/anatomy/reports", json=report, headers=H).status_code == 404
    learner.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    first = learner.post("/api/anatomy/reports", json=report, headers=H).json()
    assert learner.post("/api/anatomy/reports", json=report, headers=H).json() == first  # sent twice
    blank = {**report, "body": "   "}
    assert learner.post("/api/anatomy/reports", json=blank, headers=H).status_code == 422
    whole = {**report, "step": None, "body": "חסר כאן שלב"}
    assert learner.post("/api/anatomy/reports", json=whole, headers=H).status_code == 201
    monkeypatch.setattr("chavruta.services.OPEN_REPORTS", 2)
    more = {**report, "body": "ועוד דיווח"}
    assert learner.post("/api/anatomy/reports", json=more, headers=H).status_code == 422

    assert learner.get("/api/anatomy/reports").status_code == 403
    rid = first["id"]
    assert learner.post(f"/api/anatomy/reports/{rid}/resolve", headers=H).status_code == 403
    admin = make(AnatomyLLM())
    sign_in(admin, "admin", ADMIN_PW)
    seen = admin.get("/api/anatomy/reports").json()
    assert [(r["ref"], r["step"], r["body"]) for r in seen] == [
        ("Shabbat 2a", 1, "חסר כאן הסבר"),
        ("Shabbat 2a", None, "חסר כאן שלב"),
    ]
    assert not {"user", "user_id", "username"} & set(seen[0])  # who reported is not shown
    assert admin.post(f"/api/anatomy/reports/{rid}/resolve", headers=H).status_code == 204
    assert [r["step"] for r in admin.get("/api/anatomy/reports").json()] == [None]
    assert admin.post("/api/anatomy/reports/999999/resolve", headers=H).status_code == 404
    # one of the learner's reports was dealt with, so there is room for another
    assert learner.post("/api/anatomy/reports", json=more, headers=H).status_code == 201


def version(n: int, status: str = "draft", **kw: Any) -> AnatomyRow:
    """An anatomy of Shabbat 2a written `n` prompt versions after the current one."""
    data = {**good(), "title": f"v{n}"}
    return AnatomyRow(
        ref="Shabbat 2a", prompt_version=anatomy_module.PROMPT_VERSION + n, model="m", data=data,
        status=status, **kw
    )  # fmt: skip


FIXED = [{"step": 0, "field": "title", "before": "a", "after": "b", "by": 1, "at": "2027-04-20T10:00:00Z"}]
CHECKED: dict[str, Any] = {"status": "reviewed", "reviewed_at": now()}


@pytest.mark.parametrize(
    ("rows", "shown"),
    [
        ([version(-1, **CHECKED), version(0)], "v-1"),
        ([version(-1, **CHECKED), version(0, corrections=FIXED)], "v-1"),  # checked, though corrected later
        ([version(-1, corrections=FIXED), version(0, **CHECKED)], "v0"),
        ([version(-1, corrections=FIXED), version(0)], "v-1"),
        ([version(-1, reviewed_at=now()), version(0)], "v-1"),  # checked once, and sent back to draft
        ([version(-2, corrections=FIXED), version(-1, reviewed_at=now()), version(0)], "v-2"),
        ([version(-2, **CHECKED), version(-1, **CHECKED), version(0)], "v-1"),  # the later of two
        ([version(-1), version(0)], "v0"),
        ([version(-1)], None),
    ],
)
@pytest.mark.usefixtures("no_anatomies")
def test_which_anatomy_is_shown_when_several_prompts_wrote_one(
    loaded: sessionmaker[Session], rows: list[AnatomyRow], shown: str | None
) -> None:
    with loaded() as s:
        for row in rows:
            s.merge(row)
            s.flush()
        s.commit()
        found = services.stored_anatomy(s, "Shabbat 2a")
        assert (found.data["title"] if found else None) == shown


@pytest.mark.usefixtures("no_anatomies")
def test_a_checked_anatomy_of_an_older_prompt_sent_back_to_draft_is_still_there(
    make: Callable[[Any], TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    llm = AnatomyLLM()
    admin = make(llm)
    sign_in(admin, "admin", ADMIN_PW)
    admin.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    admin.post("/api/anatomy/review", json={"ref": "Shabbat 2a", "status": "reviewed"}, headers=H)
    monkeypatch.setattr("chavruta.anatomy.PROMPT_VERSION", anatomy_module.PROMPT_VERSION + 1)
    back = admin.post("/api/anatomy/review", json={"ref": "Shabbat 2a", "status": "draft"}, headers=H).json()
    # a draft says of itself only that it is one, not who once checked it
    assert (back["status"], back["reviewed_by"], back["reviewed_at"]) == ("draft", None, None)
    learner = make(llm)
    sign_in(learner)
    assert learner.get("/api/anatomy", params={"ref": "Shabbat 2a"}).json()["status"] == "draft"  # was a 404
    assert learner.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H).status_code == 200
    assert llm.calls == 1  # and it was not paid for again
    again = admin.post("/api/anatomy/review", json={"ref": "Shabbat 2a", "status": "reviewed"}, headers=H)
    assert again.json()["status"] == "reviewed" and again.json()["reviewed_by"]


@pytest.mark.usefixtures("no_anatomies")
def test_a_report_on_a_map_that_is_no_longer_shown_is_not_listed_and_takes_no_place(
    make: Callable[[Any], TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    """After a new prompt wrote its own map, "step 1" of the old one is another step."""
    monkeypatch.setattr("chavruta.services.OPEN_REPORTS", 1)
    learner, admin = make(AnatomyLLM()), make(AnatomyLLM())
    sign_in(learner)
    sign_in(admin, "admin", ADMIN_PW)
    learner.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    old = {"ref": "Shabbat 2a", "step": 1, "body": "על המפה הישנה"}
    assert learner.post("/api/anatomy/reports", json=old, headers=H).status_code == 201

    def listed() -> list[str]:
        return [r["body"] for r in admin.get("/api/anatomy/reports").json()]

    assert listed() == [old["body"]]
    monkeypatch.setattr("chavruta.anatomy.PROMPT_VERSION", anatomy_module.PROMPT_VERSION + 1)
    assert listed() == []  # its map is not shown, and there is no new one yet
    learner.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    assert listed() == []
    new = {**old, "body": "על המפה החדשה"}
    assert learner.post("/api/anatomy/reports", json=new, headers=H).status_code == 201
    assert listed() == [new["body"]]
    beside = admin.get("/api/anatomy", params={"ref": "Shabbat 2a"}).json()["reports"]
    assert [r["body"] for r in beside] == [new["body"]]
    one_more = {**old, "body": "ועוד אחד"}
    assert learner.post("/api/anatomy/reports", json=one_more, headers=H).status_code == 422


@pytest.mark.usefixtures("no_anatomies")
def test_a_nul_in_a_report_or_a_correction_is_dropped(make: Callable[[Any], TestClient]) -> None:
    admin = make(AnatomyLLM())
    sign_in(admin, "admin", ADMIN_PW)
    admin.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    report = {"ref": "Shabbat 2a", "step": 1, "body": "חסר\0 כאן הסבר"}
    assert admin.post("/api/anatomy/reports", json=report, headers=H).status_code == 201
    assert [r["body"] for r in admin.get("/api/anatomy/reports").json()] == ["חסר כאן הסבר"]
    fix = {"ref": "Shabbat 2a", "step": 1, "field": "gloss", "value": "הסבר\0 מתוקן"}
    fixed = admin.put("/api/anatomy/steps", json=fix, headers=H)
    assert fixed.status_code == 200 and fixed.json()["anatomy"]["steps"][1]["gloss"] == "הסבר מתוקן"
    for path, body in (("reports", {**report, "body": "\0"}), ("steps", {**fix, "value": "\0"})):
        send = admin.post if path == "reports" else admin.put
        assert send(f"/api/anatomy/{path}", json=body, headers=H).status_code == 422


@pytest.mark.usefixtures("no_anatomies")
def test_two_corrections_at_once_are_both_kept(
    make: Callable[[Any], TestClient], loaded: sessionmaker[Session]
) -> None:
    """The second reads the anatomy while the first is not committed yet: without the lock on the row
    it would write its step over the old text of the other."""
    client = make(AnatomyLLM())
    sign_in(client, "admin", ADMIN_PW)
    client.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)

    def second() -> None:
        with loaded() as other:
            boss = other.scalars(select(User).where(User.username == "admin")).one()
            services.correct_anatomy(other, boss, "Shabbat 2a", 1, "gloss", "התיקון השני")

    with loaded() as s, ThreadPoolExecutor() as pool:
        row = s.scalars(select(AnatomyRow).with_for_update()).one()
        steps = [{**row.data["steps"][0], "gloss": "התיקון הראשון"}, *row.data["steps"][1:]]
        row.data, row.corrections = {**row.data, "steps": steps}, FIXED
        s.flush()
        running = pool.submit(second)
        until_one_waits_for_a_lock(loaded)
        s.commit()
        running.result(timeout=20)
    kept = client.get("/api/anatomy", params={"ref": "Shabbat 2a"}).json()
    assert [x["gloss"] for x in kept["anatomy"]["steps"][:2]] == ["התיקון הראשון", "התיקון השני"]
    assert kept["corrections"] == 2
