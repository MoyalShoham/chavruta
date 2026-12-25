"""Review cards made from a step of an anatomy: no model call, each step once, each learner's alone."""

from __future__ import annotations

from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete
from sqlalchemy.orm import Session, sessionmaker

from chavruta.db import AnatomyReport, AnatomyRow, Card
from tests.test_anatomy import AnatomyLLM
from tests.test_api import ADMIN_PW, WEEKDAY, H, build, sign_in

pytestmark = pytest.mark.db

STEP = {
    "ref": "Shabbat 2a:2",
    "step": 1,
    "front": "ומה בשבועות?\nהגמרא · שאלה\nמה השאלה?",
    "back": "הגמרא מביאה משנה דומה במסכת שבועות.",
}


class NoModel:
    """A model that must not be asked."""

    def create(self, request: dict[str, Any]) -> dict[str, Any]:
        raise AssertionError("the model was asked")


@pytest.fixture
def make(loaded: sessionmaker[Session]) -> Callable[..., TestClient]:
    with loaded() as s:
        s.execute(delete(Card))
        s.execute(delete(AnatomyReport))
        s.execute(delete(AnatomyRow))
        s.commit()
    return lambda llm=None, **kw: build(loaded, llm or NoModel(), **kw)


def steps_of(client: TestClient) -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = client.get("/api/sugya", params={"ref": "Shabbat 2a"}).json()[
        "saved_steps"
    ]
    return result


def test_a_step_is_saved_as_a_card_with_the_learners_wording_and_no_model(
    make: Callable[..., TestClient],
) -> None:
    client = make()
    sign_in(client)
    edited = {**STEP, "front": "מה מביאים משבועות?"}
    r = client.post("/api/cards", json=edited, headers=H)
    assert r.status_code == 201, r.text
    card = r.json()
    assert (card["front"], card["back"]) == (edited["front"], STEP["back"])
    assert (card["ref"], card["step"], card["origin"]) == ("Shabbat 2a:2", 1, "anatomy")
    # the server holds no anatomy of this amud, so it says nothing of one
    assert (card["anatomy"], card["changed"]) == (None, False)
    # it waits with the other cards, and is scheduled like them
    assert [c["id"] for c in client.get("/api/cards", params={"due": True}).json()] == [card["id"]]
    reviewed = client.post(f"/api/cards/{card['id']}/review", json={"grade": 4}, headers=H).json()
    assert reviewed["interval"] == 1 and reviewed["step"] == 1
    assert client.get("/api/cards", params={"due": True}).json() == []
    tomorrow = make(now=WEEKDAY + timedelta(days=1))
    sign_in(tomorrow)
    assert [c["step"] for c in tomorrow.get("/api/cards", params={"due": True}).json()] == [1]


def test_a_step_is_saved_once_and_can_be_saved_again_after_it_is_removed(
    make: Callable[..., TestClient],
) -> None:
    client = make()
    sign_in(client)
    first = client.post("/api/cards", json=STEP, headers=H).json()
    again = client.post("/api/cards", json={**STEP, "front": "another"}, headers=H)
    assert again.status_code == 409 and again.json()["reason"] == "step_saved"
    assert [c["front"] for c in client.get("/api/cards").json()] == [STEP["front"]]
    assert steps_of(client) == [{"id": first["id"], "ref": "Shabbat 2a:2", "step": 1}]
    # another step of the same line, and any number of cards that are from no step
    assert client.post("/api/cards", json={**STEP, "step": 2}, headers=H).status_code == 201
    plain = {k: v for k, v in STEP.items() if k != "step"}
    for _ in range(2):
        made = client.post("/api/cards", json=plain, headers=H)
        assert made.status_code == 201 and made.json()["origin"] == "manual"
    assert [x["step"] for x in steps_of(client)] == [1, 2]
    assert client.delete(f"/api/cards/{first['id']}", headers=H).status_code == 204
    assert [x["step"] for x in steps_of(client)] == [2]
    assert client.post("/api/cards", json=STEP, headers=H).status_code == 201


def test_a_saved_step_is_its_learners_alone(make: Callable[..., TestClient]) -> None:
    client = make()
    sign_in(client)
    card = client.post("/api/cards", json=STEP, headers=H).json()
    other = make()
    sign_in(other, "admin", ADMIN_PW)
    assert steps_of(other) == [] and other.get("/api/cards").json() == []
    assert other.delete(f"/api/cards/{card['id']}", headers=H).status_code == 404
    assert other.post(f"/api/cards/{card['id']}/review", json={"grade": 4}, headers=H).status_code == 404
    assert other.post("/api/cards", json=STEP, headers=H).status_code == 201  # their own, of the same step
    guest = make(guest_reading=True)
    assert steps_of(guest) == []
    refused = guest.post("/api/cards", json=STEP, headers=H)
    assert refused.status_code == 401 and refused.json()["reason"] == "sign_in"


@pytest.mark.parametrize(
    "wrong", [{"step": -1}, {"step": 100}, {"ref": "Shabbat 2a"}, {"front": " "}, {"back": ""}]
)
def test_a_step_that_cannot_be_is_refused(make: Callable[..., TestClient], wrong: dict[str, Any]) -> None:
    client = make()
    sign_in(client)
    r = client.post("/api/cards", json={**STEP, **wrong}, headers=H)
    assert r.status_code == 422 and r.json()["reason"] == "invalid"
    assert client.get("/api/cards").json() == []


def test_the_card_knows_a_draft_from_a_checked_anatomy_and_a_step_that_changed(
    make: Callable[..., TestClient],
) -> None:
    llm = AnatomyLLM()
    client = make(llm)
    sign_in(client)
    client.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)

    def now() -> dict[int, tuple[str, bool]]:
        return {c["step"]: (c["anatomy"], c["changed"]) for c in client.get("/api/cards").json()}

    made = client.post("/api/cards", json=STEP, headers=H).json()
    assert (made["anatomy"], made["changed"]) == ("draft", False)
    client.post("/api/cards", json={**STEP, "ref": "Shabbat 2a:1", "step": 0}, headers=H)
    admin = make(llm)
    sign_in(admin, "admin", ADMIN_PW)
    fix = {"ref": "Shabbat 2a", "step": 1, "field": "gloss", "value": "הסבר מתוקן"}
    assert admin.put("/api/anatomy/steps", json=fix, headers=H).status_code == 200
    # the card keeps the words it was saved with, and says that they are not the ones on the page now
    assert now() == {0: ("draft", False), 1: ("draft", True)}
    assert {c["back"] for c in client.get("/api/cards").json()} == {STEP["back"]}
    admin.post("/api/anatomy/review", json={"ref": "Shabbat 2a", "status": "reviewed"}, headers=H)
    assert now() == {0: ("reviewed", False), 1: ("reviewed", True)}
    # saved again, it has the corrected words and nothing to say
    client.delete(f"/api/cards/{made['id']}", headers=H)
    client.post("/api/cards", json={**STEP, "back": fix["value"]}, headers=H)
    assert now() == {0: ("reviewed", False), 1: ("reviewed", False)}
    assert llm.calls == 1  # the anatomy itself; no card asked the model
