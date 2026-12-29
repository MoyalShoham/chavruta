"""Reading without an account: what is open to a guest, and that nothing else is.

`test_every_route_is_closed_to_guests_unless_listed` walks all the routes of the app. A new route
fails it only if it is open; opening one is a decision, made in guests.py and here."""

from __future__ import annotations

import re
import threading
import time
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from typing import Any, cast

import httpx2
import pytest
from fastapi import FastAPI
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, sessionmaker

from chavruta import dictionary
from chavruta.api import AppState
from chavruta.db import AiUsage, AnatomyReport, AnatomyRow, LoginSession, ModelSpend, User
from chavruta.guests import GuestBusyError, GuestLimitError, GuestLimits, _network
from chavruta.sefaria import SefariaClient, before_request
from tests.test_anatomy import AnatomyLLM
from tests.test_api import ADMIN_PW, PESACH, WEEKDAY, H, answer_llm, build, sefaria_handler, sign_in

READS = {
    ("GET", "/api/works"): {},
    ("GET", "/api/shas"): {},
    ("GET", "/api/sugya"): {"ref": "Shabbat 2a"},
    ("GET", "/api/links"): {"ref": "Shabbat 2a"},
    ("GET", "/api/anatomy"): {"ref": "Shabbat 2a"},
    ("GET", "/api/daf-yomi"): {},
    ("GET", "/api/words"): {"word": "אמר", "ref": "Berakhot 2a:12"},
}
#: Open to anyone, with or without guest reading: they do not answer 401 for want of an account.
#: (The webhook answers its own 401, "bad signature".)
OPEN = {
    ("GET", "/api/health"),
    ("GET", "/api/status"),
    ("GET", "/api/legal"),
    ("POST", "/api/session"),
    ("DELETE", "/api/session"),
    ("POST", "/api/signup"),
    ("POST", "/api/password/reset"),
    ("GET", "/api/billing/client"),
    ("POST", "/api/billing/paddle"),
}


#: A word as the page cuts it out of the text (Dictionary.tsx).
WORD_ON_THE_PAGE = re.compile("[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7א-ת]+")


class NoModel:
    """Fails the test if anything a guest does reaches the model."""

    def create(self, request: dict[str, Any]) -> dict[str, Any]:
        raise AssertionError("a guest reached the model")


@pytest.fixture
def make(loaded: sessionmaker[Session]) -> Callable[..., TestClient]:
    def _make(llm: Any = None, **kw: Any) -> TestClient:
        return build(loaded, llm or NoModel(), **kw)

    return _make


@pytest.fixture
def an_anatomy(loaded: sessionmaker[Session]) -> str:
    """An anatomy that a named account had written, as the model writes one."""
    with loaded() as s:
        s.execute(delete(AnatomyRow))
        s.commit()
    writer = build(loaded, AnatomyLLM())
    sign_in(writer, "admin", ADMIN_PW)
    assert writer.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H).status_code == 200
    return "Shabbat 2a"


def routes(client: TestClient) -> set[tuple[str, str]]:
    app: Any = client.app
    return {(m, r.path) for r in app.routes if isinstance(r, APIRoute) for m in r.methods or ()}


def visit(client: TestClient, method: str, path: str) -> httpx2.Response:
    url = path
    for name in ("conversation", "note", "card", "plan", "work", "report", "announcement"):
        url = url.replace("{" + name + "_id}", "1")
    url = url.replace("{username}", "learner")
    assert "{" not in url, f"give the test a value for {path}"
    params = READS.get((method, path), {})
    body: dict[str, Any] | None = {} if method in ("POST", "PUT") else None
    return client.request(method, url, params=params, json=body, headers=H)


@pytest.mark.db
def test_every_route_is_closed_to_guests_unless_listed(
    make: Callable[..., TestClient], an_anatomy: str
) -> None:
    client = make(billing=True, signup=True, api_docs=True)
    every = routes(client)
    assert len(every) > 30
    assert set(READS) <= every
    assert every >= OPEN
    assert {  # what teaches with the model, or says something about an anatomy, takes an account
        ("POST", "/api/ask"),
        ("GET", "/api/anatomy/reports"),
        ("POST", "/api/anatomy/reports"),
        ("POST", "/api/anatomy/reports/{report_id}/resolve"),
        ("POST", "/api/anatomy/review"),
        ("PUT", "/api/anatomy/steps"),
        ("GET", "/api/docs"),  # FastAPI's own routes for these two would not run the gate
        ("GET", "/api/openapi.json"),
    } <= every - set(READS) - OPEN
    for method, path in sorted(every):
        r = visit(client, method, path)
        if (method, path) in READS:
            assert r.status_code == 200, (method, path, r.text)
        elif (method, path) in OPEN:
            assert r.json().get("reason") != "sign_in", (method, path)
        else:
            assert (r.status_code, r.json()["reason"]) == (401, "sign_in"), (method, path)


@pytest.mark.db
def test_a_route_no_one_listed_is_closed_even_if_it_forgets_to_ask(make: Callable[..., TestClient]) -> None:
    client = make()
    app = cast(FastAPI, client.app)

    @app.get("/api/brand-new")
    def brand_new() -> dict[str, str]:
        return {"secret": "yes"}

    r = client.get("/api/brand-new")
    assert r.status_code == 401 and "secret" not in r.text
    sign_in(client)
    assert client.get("/api/brand-new").json() == {"secret": "yes"}


@pytest.mark.db
def test_the_api_docs_are_off_unless_asked_for_and_then_for_accounts(
    make: Callable[..., TestClient],
) -> None:
    pages = ("/api/docs", "/api/openapi.json", "/docs", "/redoc", "/openapi.json")
    assert [make().get(p).status_code for p in pages] == [404] * 5
    client = make(api_docs=True)
    assert [client.get(p).status_code for p in pages] == [401, 401, 404, 404, 404]
    sign_in(client)
    assert "/api/openapi.json" in client.get("/api/docs").text
    assert "/api/ask" in client.get("/api/openapi.json").json()["paths"]


@pytest.mark.db
def test_guest_reading_can_be_turned_off(make: Callable[..., TestClient], an_anatomy: str) -> None:
    client = make(guest_reading=False)
    assert client.get("/api/status").json()["guest_reading"] is False
    for method, path in sorted(routes(client) - OPEN):
        r = visit(client, method, path)
        assert (r.status_code, r.json()["detail"]) == (401, "sign in first"), (method, path)
    sign_in(client)
    for method, path in READS:
        assert visit(client, method, path).status_code == 200, path


def _count(sessions: sessionmaker[Session], table: Any) -> int:
    with sessions() as s:
        return s.scalar(select(func.count()).select_from(table)) or 0


@pytest.mark.db
def test_guests_cost_nothing_and_write_nothing(
    make: Callable[..., TestClient], loaded: sessionmaker[Session], an_anatomy: str
) -> None:
    client = make(billing=True)  # the model behind it fails the test if it is called
    tables = (ModelSpend, AiUsage, AnatomyRow, AnatomyReport, User, LoginSession)
    before = [_count(loaded, t) for t in tables]
    for method, path in READS:
        assert visit(client, method, path).status_code == 200
    for path, body in (
        ("/api/ask", {"question": "שמע ישראל"}),
        ("/api/ask", {"question": "x", "mode": "chavruta", "anchor_ref": "Berakhot 2a:1"}),
        ("/api/ask", {"question": "x", "mode": "explain", "anchor_ref": "Berakhot 2a:1"}),
        ("/api/anatomy/reports", {"ref": an_anatomy, "step": 0, "body": "x"}),
        ("/api/cards/suggest", {"unit": "Berakhot 2a:1"}),
        ("/api/anatomy", {"ref": "Shabbat 2b"}),
        ("/api/anatomy", {"ref": an_anatomy}),
        ("/api/notes", {"ref": "Berakhot 2a:1", "body": "x"}),
        ("/api/plans", {"kind": "daf_yomi"}),
    ):
        assert client.post(path, json=body, headers=H).status_code == 401, path
    assert [_count(loaded, t) for t in tables] == before


@pytest.mark.db
def test_a_guest_sees_no_notes_and_no_names(make: Callable[..., TestClient], an_anatomy: str) -> None:
    mine = f"note-{uuid.uuid4().hex}"
    member = make(answer_llm())
    sign_in(member)
    note = member.post("/api/notes", json={"ref": "Berakhot 2a:1", "body": mine}, headers=H).json()
    assert mine in member.get("/api/sugya", params={"ref": "Berakhot 2a"}).text
    guest = make()
    page = guest.get("/api/sugya", params={"ref": "Berakhot 2a"})
    assert page.json()["notes"] == [] and mine not in page.text
    assert (
        page.json()["segments"] == member.get("/api/sugya", params={"ref": "Berakhot 2a"}).json()["segments"]
    )
    member.delete(f"/api/notes/{note['id']}", headers=H)


@pytest.mark.db
def test_a_guest_sees_that_an_anatomy_was_checked_and_not_by_whom(
    make: Callable[..., TestClient], an_anatomy: str
) -> None:
    ref = {"ref": an_anatomy}
    learner, admin, guest = make(), make(), make()
    sign_in(learner)
    sign_in(admin, "admin", ADMIN_PW)
    said = f"report-{uuid.uuid4().hex}"
    report = {**ref, "step": 0, "body": said}
    assert learner.post("/api/anatomy/reports", json=report, headers=H).status_code == 201
    fix = {**ref, "step": 0, "field": "gloss", "value": "הסבר מתוקן"}
    assert admin.put("/api/anatomy/steps", json=fix, headers=H).status_code == 200
    assert admin.post("/api/anatomy/review", json={**ref, "status": "reviewed"}, headers=H).status_code == 200

    page = guest.get("/api/anatomy", params=ref)
    seen = page.json()
    assert set(seen) == {"ref", "model", "created_at", "anatomy", "status", "reviewed_at", "corrections"}
    assert (seen["status"], seen["corrections"]) == ("reviewed", 1)  # how many, and not the log
    assert seen["anatomy"]["steps"][0]["gloss"] == "הסבר מתוקן"
    assert said not in page.text and "admin" not in page.text.lower()

    known = learner.get("/api/anatomy", params=ref).json()
    assert known["reviewed_by"] == "Admin" and "reports" not in known
    checked = admin.get("/api/anatomy", params=ref).json()
    assert checked["reviewed_by"] == "Admin" and [r["body"] for r in checked["reports"]] == [said]


@pytest.mark.db
def test_a_guest_does_not_see_which_lines_were_explained_to_others(make: Callable[..., TestClient]) -> None:
    member, guest = make(answer_llm()), make()
    sign_in(member)
    line = {"question": "הסבירי לי את השורה", "mode": "explain", "anchor_ref": "Berakhot 2a:1"}
    assert member.post("/api/ask", json=line, headers=H).json()["status"] == "answered"
    page = {"ref": "Berakhot 2a"}
    assert "Berakhot 2a:1" in member.get("/api/sugya", params=page).json()["explained"]
    assert guest.get("/api/sugya", params=page).json()["explained"] == {}


@pytest.mark.db
def test_an_expired_or_foreign_cookie_reads_as_a_guest(make: Callable[..., TestClient]) -> None:
    client = make()
    client.cookies.set("chavruta_session", "not-a-session")
    assert client.get("/api/sugya", params={"ref": "Berakhot 2a"}).json()["notes"] == []
    assert client.get("/api/me").status_code == 401


@pytest.mark.db
def test_what_is_read_as_a_guest_says_so_and_nothing_else_does(make: Callable[..., TestClient]) -> None:
    """The app of someone whose session ended sees it on the next daf it opens."""
    client = make()
    page = {"ref": "Berakhot 2a"}
    assert client.get("/api/sugya", params=page).headers["X-Chavruta-Viewer"] == "guest"
    sign_in(client)
    for path in ("/api/sugya", "/api/links", "/api/notes"):
        assert "X-Chavruta-Viewer" not in client.get(path, params=page).headers
    client.cookies.set("chavruta_session", "one that ended", domain="testserver.local", path="/")
    assert client.get("/api/sugya", params=page).headers["X-Chavruta-Viewer"] == "guest"
    for path in ("/api/status", "/api/health"):
        assert "X-Chavruta-Viewer" not in client.get(path).headers


@pytest.mark.db
def test_closed_to_guests_too_on_yom_tov(make: Callable[..., TestClient]) -> None:
    client = make(now=PESACH)
    for method, path in READS:
        assert visit(client, method, path).status_code == 423, path


# ---- what a guest can make this server fetch ----------------------------------------------------------


def test_requests_are_limited_per_address() -> None:
    limits = GuestLimits(requests=2)
    limits.take("203.0.113.5")
    limits.take("203.0.113.5")
    with pytest.raises(GuestLimitError):
        limits.take("203.0.113.5")
    limits.take("203.0.113.6")


def test_one_ipv6_home_is_one_guest() -> None:
    assert _network("2001:db8:1:2:aaaa::1") == _network("2001:db8:1:2:bbbb::2") != _network("2001:db8:1:3::1")
    assert _network("::ffff:203.0.113.5") == "203.0.113.5"
    assert _network("?") == "?"


def counting(
    sessions: sessionmaker[Session], limits: GuestLimits, tmp: Any, answer: Any = sefaria_handler
) -> tuple[TestClient, list[str]]:
    """The app with a cache, and the requests it really sent to Sefaria."""
    client = build(sessions, NoModel())
    state: AppState = client.app.state.chavruta  # type: ignore[attr-defined]
    sent: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        sent.append(str(request.url))
        response: httpx2.Response = answer(request)
        return response

    state.sefaria = SefariaClient(
        cache_dir=tmp, client=httpx2.Client(transport=httpx2.MockTransport(handler)), min_interval=0
    )
    state.guests = limits
    return client, sent


@pytest.mark.db
def test_what_is_cached_is_free_and_only_real_requests_are_counted(
    loaded: sessionmaker[Session], tmp_path: Any
) -> None:
    client, sent = counting(loaded, GuestLimits(), tmp_path)
    assert client.get("/api/sugya", params={"ref": "Shabbat 2a"}).status_code == 200
    first = len(sent)
    assert first > 0
    client.app.state.chavruta.guests = GuestLimits(fetches=1)  # type: ignore[attr-defined]
    for _ in range(3):  # the same daf again: from the cache
        assert client.get("/api/sugya", params={"ref": "Shabbat 2a"}).status_code == 200
    assert client.get("/api/sugya", params={"ref": "Berakhot 2a"}).status_code == 200  # the library's own
    assert len(sent) == first
    assert client.get("/api/links", params={"ref": "Shabbat 2a"}).status_code == 200  # the one allowed
    r = client.get("/api/links", params={"ref": "Berakhot 2a"})
    assert (r.status_code, r.json()["reason"]) == (429, "guest_limit")
    assert len(sent) == first + 1
    sign_in(client)  # an account is not limited
    assert client.get("/api/links", params={"ref": "Berakhot 2a"}).status_code == 200


@pytest.mark.db
def test_all_guests_together_are_limited_too(loaded: sessionmaker[Session], tmp_path: Any) -> None:
    client, _ = counting(loaded, GuestLimits(fetches_together=1), tmp_path)
    client.app.state.chavruta.settings.trust_proxy = True  # type: ignore[attr-defined]
    ask = {"ref": "Shabbat 2a"}
    first = client.get("/api/links", params=ask, headers={"X-Forwarded-For": "203.0.113.5"})
    assert first.status_code == 200
    other = client.get(
        "/api/links", params={"ref": "Berakhot 2a"}, headers={"X-Forwarded-For": "203.0.113.6"}
    )
    assert other.status_code == 429


@pytest.mark.db
def test_a_guest_cannot_ask_sefaria_about_anything(loaded: sessionmaker[Session], tmp_path: Any) -> None:
    client, sent = counting(loaded, GuestLimits(), tmp_path)
    for ref in ("Zohar 1:1", "Shabbat 999a", "Genesis"):
        assert client.get("/api/links", params={"ref": ref}).status_code == 404
        assert client.get("/api/sugya", params={"ref": ref}).status_code == 404
    assert client.get("/api/daf-yomi", params={"day": "1999-01-01"}).status_code == 422
    assert sent == []


#: The routes a guest can make this server ask Sefaria through, each with a request that asks.
FETCHES = {path: READS[("GET", path)] for path in ("/api/sugya", "/api/links", "/api/daf-yomi", "/api/words")}


@pytest.mark.db
@pytest.mark.parametrize("path", FETCHES)
@pytest.mark.parametrize("limit", [{"fetches": 0}, {"fetches_together": 0}])
def test_every_route_that_asks_sefaria_counts_what_a_guest_asks(
    loaded: sessionmaker[Session], tmp_path: Any, path: str, limit: dict[str, int]
) -> None:
    client, sent = counting(loaded, GuestLimits(**limit), tmp_path)
    r = client.get(path, params=FETCHES[path])
    assert (r.status_code, r.json()["reason"]) == (429, "guest_limit")
    assert sent == []
    sign_in(client)  # an account is not limited
    assert client.get(path, params=FETCHES[path]).status_code == 200 and sent


@pytest.mark.db
@pytest.mark.parametrize("path", [path for _, path in READS])
def test_every_route_a_guest_reads_counts_their_requests(
    make: Callable[..., TestClient], an_anatomy: str, path: str
) -> None:
    client = make()
    client.app.state.chavruta.guests = GuestLimits(requests=2)  # type: ignore[attr-defined]
    assert [visit(client, "GET", path).status_code for _ in range(3)] == [200, 200, 429]
    other = "/api/shas" if path != "/api/shas" else "/api/works"
    assert client.get(other).json()["reason"] == "guest_limit"  # one count for all of them
    assert client.get("/api/status").status_code == 200  # which the app needs to say anything at all
    sign_in(client)
    assert visit(client, "GET", path).status_code == 200


@pytest.mark.db
def test_a_place_has_one_name_in_the_cache_however_it_is_written(
    loaded: sessionmaker[Session], tmp_path: Any
) -> None:
    client, sent = counting(loaded, GuestLimits(), tmp_path)

    def links(ref: str) -> httpx2.Response:
        return client.get("/api/links", params={"ref": ref})

    for ref in ("Shabbat 2a", "Shabbat 2", " Shabbat   2a ", "Shabbat  2"):
        assert links(ref).json()["ref"] == "Shabbat 2a", ref
    assert len(sent) == len(list(tmp_path.iterdir())) == 1
    assert links("Berakhot 2a:1").json()["ref"] == "Berakhot 2a:1"  # a line of the library
    assert len(sent) == 2
    nowhere = (
        "Shabbat 2a:1-3",
        "Shabbat 2a-2b",
        "Shabbat 2a:001",
        "Shabbat 2a:1:1",
        "Shabbat 2a: 1",
        "Shabbat 2a:",
        "Shabbat 2a.1",
        "shabbat 2a",
        "Berakhot 2a:1-3",
        "Berakhot 2a:01",
        "Berakhot 2a:99",
        "Rashi on Berakhot 2a:1:99",
    )
    for signed_in in (False, True):  # an account's names would fill the same disk
        if signed_in:
            sign_in(client)
        for ref in nowhere:
            r = links(ref)
            assert (r.status_code, r.json()["reason"]) == (404, "not_in_library"), (signed_in, ref)
        assert len(sent) == len(list(tmp_path.iterdir())) == 2
    # whether a daf read from Sefaria has a line, the daf itself tells
    assert links("Shabbat 2a:2").status_code == links("Rashi on Shabbat 2a:1:1").status_code == 200
    files = len(list(tmp_path.iterdir()))
    for ref in ("Shabbat 2a:3", "Shabbat 2a:999", "Tosafot on Shabbat 2a:1:1"):
        assert links(ref).status_code == 404, ref
    assert len(list(tmp_path.iterdir())) == files


@pytest.mark.db
def test_a_guest_looks_up_whole_words_and_not_parts_of_them(
    loaded: sessionmaker[Session], tmp_path: Any
) -> None:
    client, sent = counting(loaded, GuestLimits(), tmp_path)
    page = client.get("/api/sugya", params={"ref": "Shabbat 2a"}).json()
    lines = [(s["ref"], t["text"]) for s in page["segments"] for t in s["texts"] if t["language"] == "he"]
    lines += [(c["ref"], c["text"]) for s in page["segments"] for c in s["commentary"]]
    on_the_page = {(ref, word) for ref, text in lines for word in WORD_ON_THE_PAGE.findall(text)}
    assert len(on_the_page) > 10
    for ref, word in on_the_page:  # every word that can be tapped has an answer
        assert client.get("/api/words", params={"word": word, "ref": ref}).status_code == 200, (ref, word)
    before = len(sent)
    ref, text = lines[0]
    whole = {dictionary.bare(w) for w in WORD_ON_THE_PAGE.findall(text)}
    letters = "".join(WORD_ON_THE_PAGE.findall(text))
    parts = {letters[i : i + n] for n in (1, 2, 3) for i in range(len(letters) - n + 1)} - whole
    assert len(parts) > 20
    for part in parts:
        r = client.get("/api/words", params={"word": part, "ref": ref})
        assert (r.status_code, r.json()["reason"]) == (422, "not_a_word"), part
    assert len(sent) == before


@pytest.mark.db
def test_guests_who_wait_for_sefaria_leave_room_for_everyone_else(
    loaded: sessionmaker[Session], tmp_path: Any
) -> None:
    """Sefaria hangs, and one address asks for sixty things at once: more than there are threads. The
    rest of the app still answers, and so do other guests for what is at hand."""
    hang, asked = threading.Event(), threading.Semaphore(0)  # released for each request that hangs

    def handler(request: httpx2.Request) -> httpx2.Response:
        if hang.is_set():
            return sefaria_handler(request)
        asked.release()
        assert hang.wait(60)
        return sefaria_handler(request)

    app, _ = counting(loaded, GuestLimits(), tmp_path, handler)
    app.app.state.chavruta.settings.trust_proxy = True  # type: ignore[attr-defined]
    one, other = {"X-Forwarded-For": "203.0.113.5"}, {"X-Forwarded-For": "203.0.113.6"}
    days = [{"day": (WEEKDAY.date() + timedelta(days=i)).isoformat()} for i in range(60)]
    with app as client, ThreadPoolExecutor(64) as pool:  # `with`: one server, with its own 40 threads
        try:
            calls = [pool.submit(client.get, "/api/daf-yomi", params=d, headers=one) for d in days]
            deadline = time.monotonic() + 20
            while sum(c.done() for c in calls) < 56 and time.monotonic() < deadline:
                time.sleep(0.02)
            told = [c.result() for c in calls if c.done()]
            assert len(told) == 56  # four of this address wait for Sefaria, and no one waits for them
            assert {(r.status_code, r.json()["reason"]) for r in told} == {(503, "guest_busy")}
            assert client.get("/api/health").status_code == 200
            daf = {"ref": "Berakhot 2a"}
            assert client.get("/api/sugya", params=daf, headers=one).status_code == 200  # at hand
            for _ in range(4):
                assert asked.acquire(blocking=False)
            others = pool.submit(client.get, "/api/links", params=daf, headers=other)
            assert asked.acquire(timeout=20)  # another guest still has a place
        finally:
            hang.set()
        assert others.result(20).status_code == 200
        assert [c.result(20).status_code for c in calls].count(200) == 4
        assert client.get("/api/daf-yomi", params=days[-1], headers=one).status_code == 200


def test_a_place_is_given_back_however_the_fetch_ends() -> None:
    limits = GuestLimits(at_once=2, at_once_each=1)

    def ask() -> None:
        call = before_request.get()
        assert call is not None
        call()

    with limits.fetching("203.0.113.5"):  # nothing was asked yet, so it holds no place
        with limits.fetching("203.0.113.5"):
            ask()
            ask()  # the same daf goes on asking in the place it has
        ask()
        with pytest.raises(GuestBusyError), limits.fetching("203.0.113.5"):
            ask()
        with limits.fetching("203.0.113.6"):
            ask()
            with pytest.raises(GuestBusyError), limits.fetching("203.0.113.7"):
                ask()
    spent = GuestLimits(fetches=0)
    with pytest.raises(GuestLimitError), spent.fetching("203.0.113.5"):
        ask()  # it took a place, and was then refused
    assert not limits._waiting and not spent._waiting


@pytest.mark.db
@pytest.mark.parametrize("who", ["guest", "a session that ended", "account"])
def test_no_connection_to_the_database_is_held_while_sefaria_answers(
    loaded: sessionmaker[Session], tmp_path: Any, who: str
) -> None:
    pool: Any = loaded.kw["bind"].pool
    held: list[tuple[str, int]] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        held.append((request.url.path, pool.checkedout()))
        return sefaria_handler(request)

    client, sent = counting(loaded, GuestLimits(), tmp_path, handler)
    if who == "account":
        sign_in(client)
    elif who != "guest":
        client.cookies.set("chavruta_session", "one that ended")
    for path, params in FETCHES.items():
        assert client.get(path, params=params).status_code == 200
    assert len(held) == len(sent) > 6
    assert {n for _, n in held} == {0}, held


@pytest.mark.db
def test_a_guest_looks_up_the_words_of_the_passage_within_the_limit(
    loaded: sessionmaker[Session], tmp_path: Any
) -> None:
    client, sent = counting(loaded, GuestLimits(), tmp_path)

    def look(word: str, ref: str = "Berakhot 2a:12") -> httpx2.Response:
        return client.get("/api/words", params={"word": word, "ref": ref})

    assert look("אָמַר").json()["entries"][0]["lexicon"] == "Jastrow Dictionary"
    first = len(sent)
    assert first > 1  # the word, and the license of each lexicon that has it
    client.app.state.chavruta.guests = GuestLimits(fetches=1)  # type: ignore[attr-defined]
    assert look("אָמַר").status_code == 200 and len(sent) == first  # from the cache
    # not in the line: nothing is asked, so guests cannot fill the cache with words of their own
    for word, ref in (("אבגד", "Berakhot 2a:12"), ("אמר", "Berakhot 2a:99"), ("say", "Berakhot 2a:12")):
        r = look(word, ref)
        assert (r.status_code, r.json()["reason"]) == (422, "not_a_word"), (word, ref)
    assert look("אמר", "Zohar 1:1").json()["reason"] == "not_in_library"
    assert len(sent) == first
    assert look("מר").status_code == 200  # the one allowed
    r = look("משעה")
    assert (r.status_code, r.json()["reason"]) == (429, "guest_limit")
    assert len(sent) == first + 1
    sign_in(client)  # an account is not limited
    assert look("משעה").status_code == 200


@pytest.mark.db
def test_a_guest_looks_up_a_word_of_a_daf_read_from_sefaria_and_of_its_rashi(
    make: Callable[..., TestClient],
) -> None:
    client = make()
    page = client.get("/api/sugya", params={"ref": "Shabbat 2a"}).json()
    line = page["segments"][0]
    rashi = next(c for c in line["commentary"] if c["work"].startswith("Rashi"))
    he = next(t["text"] for t in line["texts"] if t["language"] == "he")
    for text, ref in ((he, line["ref"]), (rashi["text"], rashi["ref"])):
        word = WORD_ON_THE_PAGE.findall(text)[0]
        assert client.get("/api/words", params={"word": word, "ref": ref}).status_code == 200, (word, ref)


@pytest.mark.db
def test_opening_an_account_still_needs_the_invite_code(make: Callable[..., TestClient]) -> None:
    client = make(signup=True, signup_code="uman-5787", billing=True)
    body = {"username": f"g{uuid.uuid4().hex[:10]}", "password": "a-good-password", "code": "guess"}
    r = client.post("/api/signup", json=body, headers=H)
    assert (r.status_code, r.json()["reason"]) == (403, "wrong_invite")
    assert client.get("/api/me").status_code == 401
