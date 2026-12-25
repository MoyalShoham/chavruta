"""Every failure a learner can meet has a reason the app can explain, and a model call that failed
costs nothing."""

from __future__ import annotations

import logging
import re
import uuid
from collections.abc import Callable
from datetime import date
from pathlib import Path
from typing import Any

import anthropic
import httpx2
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete
from sqlalchemy.orm import Session, sessionmaker

from chavruta import budget, problems
from chavruta.api import AppState
from chavruta.budget import BudgetLLM
from chavruta.db import AnatomyRow
from chavruta.llm import CLASSIFIER_MODEL, AnthropicLLM, Mode, RecordingLLM
from chavruta.sefaria import SefariaClient
from tests.test_anatomy import AnatomyLLM
from tests.test_answer import ScriptedLLM, cite, classification, text_response
from tests.test_api import ADMIN_PW, H, answer_llm, build, sign_in

Q = {"question": "שמע ישראל"}
LINE = {"question": "הסבירי לי את השורה", "mode": "explain", "anchor_ref": "Berakhot 2a:1"}
CARDS = {"unit": "Berakhot 2a:1"}
REQUEST = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")


def status_error(code: int, message: str = "x", kind: str = "api_error") -> Exception:
    """The error as the real SDK raises it for this answer of the API."""
    body = {"type": "error", "error": {"type": kind, "message": message}}
    client = anthropic.Anthropic(
        api_key="sk-ant-test-0123456789",
        max_retries=0,
        http_client=httpx2.Client(transport=httpx2.MockTransport(lambda r: httpx2.Response(code, json=body))),
    )
    with pytest.raises(anthropic.APIStatusError) as e:
        client.messages.create(model="m", max_tokens=1, messages=[{"role": "user", "content": "x"}])
    return e.value


class Failing:
    """A model whose calls fail; with `after_classifying`, only the answer itself does."""

    def __init__(self, error: Exception, after_classifying: bool = False) -> None:
        self.error, self.after_classifying = error, after_classifying
        self.calls = 0

    def create(self, request: dict[str, Any]) -> dict[str, Any]:
        self.calls += 1
        if self.after_classifying and request["model"] == CLASSIFIER_MODEL:
            return {**ScriptedLLM(classification()).create(request), "usage": {"input_tokens": 1000}}
        raise self.error


FAILURES: list[tuple[Any, int, str]] = [
    (lambda: status_error(529, "Overloaded", "overloaded_error"), 503, "model_busy"),
    (lambda: status_error(429, "rate limit", "rate_limit_error"), 503, "model_busy"),
    (lambda: status_error(500), 503, "model_busy"),
    (lambda: status_error(401, "invalid x-api-key", "authentication_error"), 503, "model_unavailable"),
    (lambda: status_error(403, "no", "permission_error"), 503, "model_unavailable"),
    (lambda: status_error(400, "Your credit balance is too low"), 503, "model_unavailable"),
    (lambda: status_error(400, "prompt is too long", "invalid_request_error"), 502, "model_rejected"),
    (lambda: anthropic.APITimeoutError(request=REQUEST), 504, "model_timeout"),
    (lambda: anthropic.APIConnectionError(request=REQUEST), 502, "model_unreachable"),
]
IDS = [
    "overloaded",
    "rate-limit",
    "500",
    "bad-key",
    "forbidden",
    "no-credit",
    "rejected",
    "timeout",
    "offline",
]


@pytest.fixture
def make(loaded: sessionmaker[Session]) -> Callable[..., TestClient]:
    def _make(llm: Any = None, **kw: Any) -> TestClient:
        return build(loaded, llm or answer_llm(), signup=True, billing=True, **kw)

    return _make


def new_account(client: TestClient) -> None:
    body = {"username": f"e{uuid.uuid4().hex[:12]}", "password": "a-good-password"}
    assert client.post("/api/signup", json=body, headers=H).status_code == 200


@pytest.mark.db
@pytest.mark.parametrize(("error", "status", "reason"), FAILURES, ids=IDS)
def test_a_model_failure_has_a_reason_everywhere_and_costs_no_question(
    make: Callable[..., TestClient],
    loaded: sessionmaker[Session],
    error: Any,
    status: int,
    reason: str,
) -> None:
    with loaded() as s:
        s.execute(delete(AnatomyRow))  # one that is written already is returned without a call
        s.commit()
    client = make(Failing(error()))
    new_account(client)
    for path, body in (("/api/ask", Q), ("/api/ask", LINE), ("/api/cards/suggest", CARDS)):
        r = client.post(path, json=body, headers=H)
        assert (r.status_code, r.json()["reason"]) == (status, reason), path
        assert isinstance(r.json()["detail"], str)
    admin = make(Failing(error()))
    sign_in(admin, "admin", ADMIN_PW)
    r = admin.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    assert (r.status_code, r.json()["reason"]) == (status, reason)
    assert client.get("/api/me").json()["usage"] == {
        "today": 0,
        "month": 0,
        "per_day": 3,
        "per_month": 20,
        "left": 3,
    }
    assert client.get("/api/conversations").json() == []  # no empty conversation is left behind


@pytest.mark.db
def test_an_answer_that_fails_half_way_costs_no_question_and_a_later_one_does(
    make: Callable[..., TestClient], loaded: sessionmaker[Session]
) -> None:
    """The classifier answered and was paid for; the answer never came. The server's budget counts
    what was paid, and the learner's quota nothing."""
    day = date(2031, 5, 2)
    failing = Failing(status_error(529), after_classifying=True)
    client = make(BudgetLLM(failing, loaded, 100, lambda: day))
    new_account(client)
    for q in (Q, LINE, Q, LINE):  # more than the three free questions of a day
        assert client.post("/api/ask", json=q, headers=H).json()["reason"] == "model_busy"
    assert failing.calls == 8
    with loaded() as s:
        assert budget.spent(s, day) == 4 * 100  # 1,000 input tokens of the classifier each
    assert client.get("/api/me").json()["usage"]["left"] == 3
    client.app.state.chavruta.bot.llm = answer_llm()  # type: ignore[attr-defined]
    assert client.post("/api/ask", json=Q, headers=H).status_code == 200
    assert client.get("/api/me").json()["usage"]["left"] == 2


@pytest.mark.db
def test_a_failure_in_a_conversation_keeps_the_conversation(make: Callable[..., TestClient]) -> None:
    client = make()
    new_account(client)
    cid = client.post("/api/ask", json=Q, headers=H).json()["conversation_id"]
    bot = client.app.state.chavruta.bot  # type: ignore[attr-defined]
    working, bot.llm = bot.llm, Failing(status_error(529))
    again = {**Q, "conversation_id": cid}
    assert client.post("/api/ask", json=again, headers=H).status_code == 503
    assert len(client.get(f"/api/conversations/{cid}").json()["messages"]) == 2
    bot.llm = working
    assert client.post("/api/ask", json=again, headers=H).status_code == 200  # the retry works


@pytest.mark.db
def test_the_log_tells_the_operator_what_happened_without_the_key(
    make: Callable[..., TestClient], caplog: pytest.LogCaptureFixture
) -> None:
    client = make(Failing(status_error(401, "invalid x-api-key sk-ant-secret-abcdef012345")))
    new_account(client)
    with caplog.at_level(logging.WARNING):
        r = client.post("/api/ask", json=Q, headers=H)
    assert "AuthenticationError 401" in caplog.text and "model_unavailable" in caplog.text
    assert "sk-ant" not in caplog.text and "sk-ant" not in r.text
    assert Q["question"] not in caplog.text


@pytest.mark.db
def test_live_mode_with_no_key_is_a_reason_and_not_a_500(
    make: Callable[..., TestClient], tmp_path: Path
) -> None:
    client = make(RecordingLLM(tmp_path, Mode.LIVE, AnthropicLLM()))
    new_account(client)
    r = client.post("/api/ask", json=Q, headers=H)
    assert (r.status_code, r.json()["reason"]) == (503, "model_unavailable")


@pytest.mark.db
def test_a_server_that_only_replays_says_so_for_a_question_and_for_a_line(
    make: Callable[..., TestClient], tmp_path: Path
) -> None:
    client = make(RecordingLLM(tmp_path, Mode.REPLAY))
    new_account(client)
    for body, reason in ((Q, "samples_only"), (LINE, "no_model")):  # no line is a sample question
        r = client.post("/api/ask", json=body, headers=H)
        assert (r.status_code, r.json()["reason"]) == (503, reason)


@pytest.mark.db
def test_an_answer_the_code_cannot_use_is_not_shown(make: Callable[..., TestClient]) -> None:
    beyond = [{"type": "text", "text": "x", "citations": [cite(99, "x")]}]
    client = make(ScriptedLLM(classification(), beyond))
    new_account(client)
    r = client.post("/api/ask", json=Q, headers=H)
    assert (r.status_code, r.json()["reason"]) == (502, "model_answer")

    class HalfJson:
        def create(self, request: dict[str, Any]) -> dict[str, Any]:
            return text_response('{"cards": [{"front": "מי')

    client = make(HalfJson())
    new_account(client)
    r = client.post("/api/cards/suggest", json=CARDS, headers=H)
    assert (r.status_code, r.json()["reason"]) == (502, "model_answer")
    assert client.get("/api/me").json()["usage"]["left"] == 3


@pytest.mark.db
def test_sefaria_down_is_one_reason_wherever_it_is_met(make: Callable[..., TestClient]) -> None:
    client = make()
    state: AppState = client.app.state.chavruta  # type: ignore[attr-defined]

    def down(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("refused", request=request)

    state.sefaria = SefariaClient(client=httpx2.Client(transport=httpx2.MockTransport(down)), min_interval=0)
    new_account(client)
    anchored = {"question": "x", "mode": "chavruta", "anchor_ref": "Shabbat 2a:1"}
    for r in (
        client.get("/api/sugya", params={"ref": "Shabbat 2a"}),
        client.get("/api/links", params={"ref": "Shabbat 2a"}),
        client.post("/api/ask", json=anchored, headers=H),
        client.post("/api/cards/suggest", json={"unit": "Shabbat 2a:1"}, headers=H),
    ):
        assert (r.status_code, r.json()["reason"]) == (502, "sefaria")
    r = client.post("/api/ask", json={**LINE, "anchor_ref": "Shabbat 2a:1"}, headers=H)
    assert (r.status_code, r.json()["reason"]) == (502, "sefaria")
    r = client.get("/api/words", params={"word": "אמר", "ref": "Berakhot 2a:1"})
    assert (r.status_code, r.json()["reason"]) == (502, "dictionary")  # the daf is there, this is not
    assert client.get("/api/me").json()["usage"]["left"] == 3


@pytest.mark.db
def test_signing_in_and_up_say_which_rule_was_broken(make: Callable[..., TestClient]) -> None:
    client = make(signup_code="uman-5787")

    def up(**kw: str) -> str:
        body = {"username": "someone", "password": "a-good-password", "code": "uman-5787", **kw}
        return str(client.post("/api/signup", json=body, headers=H).json()["reason"])

    assert up(username="רחל") == "username_rules"
    assert up(password="short") == "password_rules"
    assert up(code="x") == "wrong_invite"
    assert up(username="admin") == "username_taken"
    wrong = client.post("/api/session", json={"username": "x", "password": "y"}, headers=H)
    empty = client.post("/api/session", json={"username": "x", "password": ""}, headers=H)
    assert wrong.json()["reason"] == empty.json()["reason"] == "wrong_credentials"


@pytest.mark.db
def test_the_dictionary_says_why_it_has_no_answer(make: Callable[..., TestClient]) -> None:
    client = make()
    new_account(client)

    def reason(**params: str) -> tuple[int, str]:
        r = client.get("/api/words", params={"word": "אמר", "ref": "Berakhot 2a:1", **params})
        return r.status_code, r.json()["reason"]

    assert reason(word="say") == reason(word="א" * 41) == (422, "not_a_word")
    assert reason(ref="Nowhere 1:1") == (422, "not_in_library")


@pytest.mark.db
def test_a_report_or_a_correction_that_is_refused_says_why(
    loaded: sessionmaker[Session], monkeypatch: pytest.MonkeyPatch
) -> None:
    with loaded() as s:
        s.execute(delete(AnatomyRow))
        s.commit()
    client = build(loaded, AnatomyLLM())
    sign_in(client, "admin", ADMIN_PW)
    report: dict[str, Any] = {"ref": "Shabbat 2a", "step": 0, "body": f"report {uuid.uuid4().hex}"}
    fix = {"ref": "Shabbat 2a", "step": 0, "field": "gloss", "value": "x"}

    def refused(method: str, path: str, body: dict[str, Any], by: TestClient = client) -> tuple[int, str]:
        r = by.request(method, path, json=body, headers=H)
        return r.status_code, r.json()["reason"]

    assert refused("POST", "/api/anatomy/reports", report) == (404, "no_anatomy")
    assert refused("PUT", "/api/anatomy/steps", fix) == (404, "no_anatomy")
    assert client.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H).status_code == 200
    assert refused("POST", "/api/anatomy/reports", {**report, "step": 99}) == (422, "not_found")
    assert refused("POST", "/api/anatomy/reports", {**report, "body": " "}) == (422, "invalid")
    assert refused("PUT", "/api/anatomy/steps", {**fix, "step": 99}) == (422, "not_found")
    assert refused("PUT", "/api/anatomy/steps", {**fix, "field": "mark"}) == (422, "invalid")
    assert refused("POST", "/api/anatomy/reports/999999/resolve", {}) == (404, "not_found")
    monkeypatch.setattr("chavruta.services.OPEN_REPORTS", 0)
    assert refused("POST", "/api/anatomy/reports", report) == (422, "reports_waiting")
    learner = build(loaded, AnatomyLLM())
    sign_in(learner)
    assert refused("PUT", "/api/anatomy/steps", fix, learner) == (403, "admin_only")
    assert learner.get("/api/anatomy/reports").json()["reason"] == "admin_only"


def test_the_app_can_explain_every_reason_the_server_gives() -> None:
    """The frontend's list of reasons, read from its source: a reason added here and not there would
    show a learner the general message instead of its own."""
    root = Path(__file__).resolve().parents[2]
    server = "\n".join(p.read_text(encoding="utf-8") for p in (root / "backend/src/chavruta").glob("*.py"))
    given = set(re.findall(r'Problem\(\s*\d+,\s*"(\w+)"', server))
    given |= set(re.findall(r'reason, why = \d+, "(\w+)"', server))
    given |= set(re.findall(r'reason(?:: str)? ?= ?"(\w+)"', server))  # raised in services.py
    given |= set(problems._FIELDS.values())
    assert {"sign_in", "budget", "model_busy", "model_timeout", "sefaria", "reset_link"} <= given
    assert {"username_rules", "not_a_word", "dictionary", "no_anatomy", "reports_waiting"} <= given
    known = (root / "frontend/src/errors.ts").read_text(encoding="utf-8")
    assert {r for r in given if not re.search(rf"^  {r}: ", known, re.M)} == set()
