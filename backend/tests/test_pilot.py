"""What a closed pilot relies on: an invite code to sign up, a free quota that holds with no payment
provider configured, and a monthly model budget over all accounts together."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from datetime import date
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from chavruta import budget
from chavruta.budget import BudgetExceededError, BudgetLLM, cost
from chavruta.llm import ANSWER_MODEL, CLASSIFIER_MODEL
from tests.test_anatomy import AnatomyLLM, no_anatomies  # noqa: F401 (a fixture)
from tests.test_api import H, answer_llm, build

Q = {"question": "שמע ישראל"}
CODE = "uman-5787"


def test_the_price_of_a_call() -> None:
    usage = {"input_tokens": 6615, "output_tokens": 1031}
    assert cost(ANSWER_MODEL, usage) == 47_080  # $0.047
    assert cost(CLASSIFIER_MODEL, usage) == 1177
    # an unknown model is counted at the highest price, and usage may be missing
    assert cost("some-new-model", usage) == cost(ANSWER_MODEL, usage)
    assert cost(ANSWER_MODEL, {"input_tokens": None}) == 0
    assert cost(ANSWER_MODEL, {"cache_creation_input_tokens": 100, "cache_read_input_tokens": 100}) == 900


class PricedLLM:
    """Every call costs $0.01: 500 output tokens of the answer model."""

    def __init__(self) -> None:
        self.calls = 0

    def create(self, request: dict[str, Any]) -> dict[str, Any]:
        self.calls += 1
        return {"usage": {"input_tokens": 0, "output_tokens": 500}}


@pytest.mark.db
def test_the_monthly_budget_stops_the_calls_and_opens_again(loaded: sessionmaker[Session]) -> None:
    day = date(2031, 1, 30)
    inner = PricedLLM()
    llm = BudgetLLM(inner, loaded, 0.03, lambda: day)
    request = {"model": ANSWER_MODEL}
    llm.create(request)
    day = date(2031, 1, 31)  # another day of the same month adds up
    llm.create(request)
    llm.create(request)
    with pytest.raises(BudgetExceededError):
        llm.create(request)
    assert inner.calls == 3
    # a restart keeps the total
    with pytest.raises(BudgetExceededError):
        BudgetLLM(inner, loaded, 0.03, lambda: day).create(request)
    with loaded() as s:
        assert budget.spent(s, day) == 30_000
    day = date(2031, 2, 1)
    llm.create(request)
    assert inner.calls == 4


@pytest.fixture
def make(loaded: sessionmaker[Session]) -> Callable[..., TestClient]:
    """As docker-compose.pilot.yml sets it: sign-up with a code, billing on, and no Paddle."""

    def _make(llm: Any = None, **kw: Any) -> TestClient:
        return build(loaded, llm or answer_llm(), billing=True, signup=True, signup_code=CODE, **kw)

    return _make


def sign_up(client: TestClient, **extra: str) -> Any:
    body = {"username": f"p{uuid.uuid4().hex[:12]}", "password": "a-good-password", **extra}
    return client.post("/api/signup", json=body, headers=H)


@pytest.mark.db
def test_an_account_needs_the_invite_code(make: Callable[..., TestClient]) -> None:
    client = make()
    status = client.get("/api/status").json()
    assert status["signup"] is True and status["signup_code"] is True
    assert CODE not in str(status)
    assert sign_up(client).status_code == 403
    assert sign_up(client, code="קוד אחר").status_code == 403
    assert client.get("/api/me").status_code == 401
    assert sign_up(client, code=f" {CODE} ").status_code == 200


@pytest.mark.db
def test_guessing_the_code_is_throttled(make: Callable[..., TestClient]) -> None:
    client = make()
    for _ in range(5):
        assert sign_up(client, code="guess").status_code == 403
    assert sign_up(client, code=CODE).status_code == 429


@pytest.mark.db
def test_a_pilot_account_has_the_free_quota_and_cannot_map_or_pay(
    make: Callable[..., TestClient],
    no_anatomies: None,  # noqa: F811
) -> None:
    llm = AnatomyLLM()
    client = make(llm)
    assert sign_up(client, code=CODE).json()["usage"]["left"] == 3
    assert client.post("/api/anatomy", json={"ref": "Berakhot 2a"}, headers=H).status_code == 402
    assert client.post("/api/billing/checkout", json={}, headers=H).status_code == 503

    client = make()
    sign_up(client, code=CODE)
    for _ in range(3):
        assert client.post("/api/ask", json=Q, headers=H).status_code == 200
    assert client.post("/api/ask", json=Q, headers=H).status_code == 402


@pytest.mark.db
def test_a_spent_budget_answers_503_and_costs_no_question(
    make: Callable[..., TestClient], loaded: sessionmaker[Session]
) -> None:
    client = make(BudgetLLM(answer_llm(), loaded, 0, lambda: date(2031, 3, 1)))
    sign_up(client, code=CODE)
    r = client.post("/api/ask", json=Q, headers=H)
    assert r.status_code == 503 and r.json()["reason"] == "budget"
    assert client.get("/api/me").json()["usage"]["left"] == 3
    assert client.get("/api/sugya", params={"ref": "Berakhot 2a"}).status_code == 200


@pytest.mark.db
def test_a_spent_budget_stops_explaining_a_line_too(
    make: Callable[..., TestClient], loaded: sessionmaker[Session]
) -> None:
    llm = answer_llm()
    client = make(BudgetLLM(llm, loaded, 0, lambda: date(2031, 3, 1)))
    sign_up(client, code=CODE)
    line = {"question": "הסבירי לי את השורה", "mode": "explain", "anchor_ref": "Berakhot 2a:1"}
    r = client.post("/api/ask", json=line, headers=H)
    assert r.status_code == 503 and r.json()["reason"] == "budget"
    assert llm.answer_requests == []
    assert client.get("/api/me").json()["usage"]["left"] == 3
    assert client.get("/api/conversations").json() == []
