"""What the admin announces inside the app: a change, or a closing 14 days before it."""

from __future__ import annotations

from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, sessionmaker

from chavruta.db import Announcement
from tests.test_api import ADMIN_PW, PESACH, WEEKDAY, H, answer_llm, build, sign_in

pytestmark = pytest.mark.db

TODAY = WEEKDAY.date()
IN_TIME = (TODAY + timedelta(days=14)).isoformat()
TOO_SOON = (TODAY + timedelta(days=13)).isoformat()


@pytest.fixture
def make(loaded: sessionmaker[Session]) -> Callable[..., TestClient]:
    with loaded() as s:
        s.execute(delete(Announcement))
        s.commit()

    def _make(admin: bool = False, **kw: Any) -> TestClient:
        client = build(loaded, answer_llm(), **kw)
        if admin:
            sign_in(client, "admin", ADMIN_PW)
        return client

    return _make


def announce(client: TestClient, **body: Any) -> Any:
    return client.post("/api/announcements", json=body, headers=H)


def shown(client: TestClient) -> Any:
    return client.get("/api/status").json()["announcements"]


def test_a_change_is_shown_to_everyone_until_it_is_taken_down(
    loaded: sessionmaker[Session], make: Callable[..., TestClient]
) -> None:
    admin, guest = make(admin=True), make(guest_reading=False)
    assert shown(guest) == []
    r = announce(admin, body="  נוסח חדש לתנאים.\n")
    assert r.status_code == 201
    one = {"id": r.json()["id"], "body": "נוסח חדש לתנאים.", "closes_on": None}
    assert r.json() == one
    assert shown(guest) == shown(admin) == [one]  # also before signing in

    assert admin.delete(f"/api/announcements/{one['id']}", headers=H).status_code == 204
    assert shown(guest) == []
    again = admin.delete(f"/api/announcements/{one['id']}", headers=H)
    assert (again.status_code, again.json()["reason"]) == (404, "not_found")
    with loaded() as s:  # what was announced, and when, is still known
        kept = s.scalars(select(Announcement)).one()
        assert (kept.body, kept.created_at, kept.removed_at) == (one["body"], WEEKDAY, WEEKDAY)


def test_a_closing_is_announced_fourteen_days_before_it_or_not_at_all(
    make: Callable[..., TestClient],
) -> None:
    admin = make(admin=True)
    for day in (TOO_SOON, TODAY.isoformat(), "2020-01-01"):
        r = announce(admin, closes_on=day, body="סוגרים")
        assert (r.status_code, r.json()["reason"]) == (422, "closing_too_soon"), day
    assert shown(admin) == []
    r = announce(admin, closes_on=IN_TIME)  # its day says enough
    assert r.status_code == 201
    assert shown(admin) == [{"id": r.json()["id"], "body": "", "closes_on": IN_TIME}]


def test_a_closing_comes_first_and_then_the_newest(make: Callable[..., TestClient]) -> None:
    admin = make(admin=True)
    announce(admin, body="first")
    announce(admin, body="closing", closes_on=IN_TIME)
    announce(admin, body="last")
    assert [a["body"] for a in shown(admin)] == ["closing", "last", "first"]


def test_an_announcement_needs_words(make: Callable[..., TestClient]) -> None:
    admin = make(admin=True)
    for body in ({}, {"body": " \n"}, {"body": "x" * 1001}, {"closes_on": "soon"}):
        r = announce(admin, **body)
        assert (r.status_code, r.json()["reason"]) == (422, "invalid"), body


def test_only_the_admin_announces_and_takes_down(make: Callable[..., TestClient]) -> None:
    posted = announce(make(admin=True), body="x").json()["id"]
    learner = make()
    for expected in (401, 403):  # as a guest, and then signed in
        assert announce(learner, body="y").status_code == expected
        assert learner.delete(f"/api/announcements/{posted}", headers=H).status_code == expected
        sign_in(learner)
    assert [a["body"] for a in shown(learner)] == ["x"]


def test_on_shabbat_the_screen_says_only_that_it_is_closed(make: Callable[..., TestClient]) -> None:
    announce(make(admin=True), body="x")
    assert shown(make(now=PESACH)) == []
