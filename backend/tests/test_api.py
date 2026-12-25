"""End to end through the HTTP API, on PostgreSQL with pgvector and a real corpus sample.

The model is scripted (no API calls); Hebcal and Sefaria answer from recorded responses."""

from __future__ import annotations

import json
import threading
import time
import urllib.parse
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import httpx2
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, text
from sqlalchemy.orm import Session, sessionmaker

from chavruta.answer import Chavruta
from chavruta.answer import Settings as AnswerSettings
from chavruta.api import CLIENT_HEADER, AppState, PasswordIn, create_app
from chavruta.config import Settings
from chavruta.db import AnatomyRow, Conversation
from chavruta.hebcal import Schedule
from chavruta.library import Library
from chavruta.llm import MissingRecordingError, Mode, RecordingLLM
from chavruta.sefaria import SefariaClient
from chavruta.services import CallLimit, Throttle, ensure_users
from tests.test_answer import FixedReranker, ScriptedLLM, cite, classification
from tests.test_dictionary import sefaria_words
from tests.test_retrieval import HashEmbedder
from tests.test_shas import GEMARA_HE, daf_texts

pytestmark = pytest.mark.db

IL = ZoneInfo("Asia/Jerusalem")
HEBCAL = json.loads((Path(__file__).parent / "fixtures" / "hebcal.json").read_text(encoding="utf-8"))
WEEKDAY = datetime(2027, 4, 20, 10, 0, tzinfo=IL)
PESACH = datetime(2027, 4, 22, 10, 0, tzinfo=IL)
H = {CLIENT_HEADER: "web"}
LEARNER_PW = "learner-password-1"
ADMIN_PW = "admin-password-12"


def sefaria_handler(request: httpx2.Request) -> httpx2.Response:
    if "/words/" in request.url.path or "/texts/versions/" in request.url.path:
        return sefaria_words(request)
    if "/links/" in request.url.path:
        return httpx2.Response(
            200,
            json=[
                {"anchorRef": "Berakhot 2a:1", "ref": "Rashi on Berakhot 2a:1:1", "category": "Commentary"},
                {
                    "anchorRef": "Berakhot 2a:1",
                    "ref": "Leviticus 22:7",
                    "category": "Tanakh",
                    "type": "quotation",
                },
                {"anchorRef": "Berakhot 2a:1", "ref": "Jerusalem Talmud Berakhot 1:1", "category": "Talmud"},
            ],
        )
    if "/v3/texts/" in request.url.path:  # Shabbat 2a, which the library does not hold
        ref = urllib.parse.unquote(request.url.path.split("/v3/texts/", 1)[1])
        data = daf_texts(ref, request.url.params.get_list("version"))
        return httpx2.Response(404 if "error" in data else 200, json=data)
    if "calendars" in request.url.path:  # the calendar names a whole daf
        return httpx2.Response(
            200, json={"calendar_items": [{"title": {"en": "Daf Yomi"}, "ref": "Berakhot 2"}]}
        )
    return httpx2.Response(404, json={})


def build(
    sessions: sessionmaker[Session],
    llm: Any,
    now: datetime = WEEKDAY,
    closing: str = "auto",
    per_hour: int = 1000,
    data_dir: Path | None = None,
    paddle: Any = None,
    **options: Any,
) -> TestClient:
    settings = Settings(learner_password=LEARNER_PW, admin_password=ADMIN_PW, closing=closing, **options)
    if data_dir is not None:
        settings.data_dir = data_dir
    with sessions() as s:
        ensure_users(s, LEARNER_PW, ADMIN_PW)
    library = Library(sessions, HashEmbedder(), FixedReranker())
    bot = Chavruta(library.retriever, library.index, llm, AnswerSettings(relevance_threshold=0.05))
    hebcal = httpx2.Client(
        transport=httpx2.MockTransport(lambda r: httpx2.Response(200, json=HEBCAL["pesach_5787"]))
    )
    state = AppState(
        settings=settings,
        sessions=sessions,
        library=library,
        llm=llm,
        bot=bot,
        schedule=Schedule(client=hebcal),
        sefaria=SefariaClient(
            client=httpx2.Client(transport=httpx2.MockTransport(sefaria_handler)), min_interval=0
        ),
        tz=IL,
        throttle=Throttle(),
        limits=CallLimit(per_hour, per_hour * 5),
        now=lambda: now,
        lock=threading.Lock(),
        paddle=paddle,
    )
    return TestClient(create_app(state))


def answer_llm() -> ScriptedLLM:
    return ScriptedLLM(
        classification(),
        [
            {
                "type": "text",
                "text": "The Mishnah opens with the time for the evening Shema.",
                "citations": [cite(0, "x")],
            }
        ],
    )


def sign_in(client: TestClient, user: str = "learner", pw: str = LEARNER_PW) -> None:
    r = client.post("/api/session", json={"username": user, "password": pw}, headers=H)
    assert r.status_code == 200, r.text


@pytest.fixture
def make(loaded: sessionmaker[Session]) -> Callable[..., TestClient]:
    with loaded() as s:  # an explained line is explained once: each test starts with none explained
        s.execute(delete(Conversation).where(Conversation.mode == "explain"))
        s.commit()

    def _make(llm: Any = None, **kw: Any) -> TestClient:
        return build(loaded, llm or answer_llm(), **kw)

    return _make


# ---- sessions ----------------------------------------------------------------------------------------


def test_sign_in_sign_out_revokes_the_session(make: Callable[..., TestClient]) -> None:
    client = make()
    assert client.get("/api/me").status_code == 401
    sign_in(client)
    assert client.get("/api/me").json()["role"] == "LEARNER"
    token = client.cookies.get("chavruta_session")
    assert client.delete("/api/session", headers=H).status_code == 200
    stale = make()
    stale.cookies.set("chavruta_session", token or "")
    assert stale.get("/api/me").status_code == 401  # the old cookie no longer works


def test_wrong_password_is_throttled_per_client_and_user(make: Callable[..., TestClient]) -> None:
    client = make()
    for _ in range(5):
        assert (
            client.post("/api/session", json={"username": "admin", "password": "nope"}, headers=H).status_code
            == 401
        )
    assert (
        client.post("/api/session", json={"username": "admin", "password": ADMIN_PW}, headers=H).status_code
        == 429
    )


def test_writes_need_the_csrf_header(make: Callable[..., TestClient]) -> None:
    client = make()
    sign_in(client)
    assert client.post("/api/notes", json={"ref": "Berakhot 2a:1", "body": "x"}).status_code == 403


def test_app_refuses_to_start_without_real_passwords() -> None:
    for bad in (None, "short", "change-me"):
        with pytest.raises(RuntimeError, match="LEARNER_PASSWORD"):
            Settings(learner_password=bad).password("learner")


def test_forwarded_for_is_ignored_unless_behind_the_bundled_proxy(make: Callable[..., TestClient]) -> None:
    """Rotating X-Forwarded-For must not reset the login throttle when nothing sets it for us."""
    client = make()
    for i in range(5):
        r = client.post(
            "/api/session",
            json={"username": "admin", "password": "nope"},
            headers={**H, "X-Forwarded-For": f"10.0.0.{i}"},
        )
        assert r.status_code == 401
    blocked = client.post(
        "/api/session",
        json={"username": "admin", "password": ADMIN_PW},
        headers={**H, "X-Forwarded-For": "10.9.9.9"},
    )
    assert blocked.status_code == 429


def test_model_calls_are_limited_per_account(make: Callable[..., TestClient]) -> None:
    client = make(per_hour=2)
    sign_in(client)
    for _ in range(2):
        assert client.post("/api/ask", json={"question": "שמע ישראל"}, headers=H).status_code == 200
    r = client.post("/api/ask", json={"question": "שמע ישראל"}, headers=H)
    assert r.status_code == 429
    assert "limit" in r.json()["detail"]


# ---- asking -------------------------------------------------------------------------------------------


def test_ask_returns_cited_sources_with_attribution_and_keeps_the_conversation(
    make: Callable[..., TestClient],
) -> None:
    client = make()
    sign_in(client)
    r = client.post("/api/ask", json={"question": "מאימתי קורין את שמע בערבית"}, headers=H)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "answered"
    cited = body["segments"][0]["citations"][0]
    source = body["sources"][cited["source_index"]]
    assert source["ref"] == cited["ref"]
    assert source["url"].startswith("https://www.sefaria.org/")
    assert all(t["license"] in ("Public Domain", "CC-BY", "CC-BY-SA") for t in source["texts"])
    conv = client.get(f"/api/conversations/{body['conversation_id']}").json()
    assert [m["role"] for m in conv["messages"]] == ["user", "assistant"]
    assert conv["messages"][1]["answer"]["segments"][0]["text"].startswith("The Mishnah")


def test_out_of_scope_is_refused_with_the_scope_explained(make: Callable[..., TestClient]) -> None:
    llm = ScriptedLLM(classification(scope="out_of_scope", kind="other"))
    client = make(llm)
    sign_in(client)
    body = client.post("/api/ask", json={"question": "Give me a lasagna recipe"}, headers=H).json()
    assert body["status"] == "refused"
    assert body["notices"][-1]["kind"] == "refusal"
    assert llm.answer_requests == []


def test_chavruta_mode_on_a_passage(make: Callable[..., TestClient]) -> None:
    llm = answer_llm()
    client = make(llm)
    sign_in(client)
    first = client.post(
        "/api/ask",
        json={"question": "Let's learn", "mode": "chavruta", "anchor_ref": "Berakhot 2a:1"},
        headers=H,
    ).json()
    client.post(
        "/api/ask",
        json={"question": "Why evening first?", "conversation_id": first["conversation_id"]},
        headers=H,
    )
    second = llm.answer_requests[-1]
    assert "Chavruta mode" in second["system"]
    assert [m["role"] for m in second["messages"]] == ["user", "assistant", "user"]
    assert (
        client.post("/api/ask", json={"question": "x", "anchor_ref": "Nowhere 1:1"}, headers=H).status_code
        == 422
    )


def explain(client: TestClient, ref: str, question: str = "הסבירי את השורה", **more: Any) -> Any:
    body = {"question": question, "mode": "explain", "anchor_ref": ref, **more}
    return client.post("/api/ask", json=body, headers=H)


def test_explain_sends_the_line_its_rashi_and_tosafot_and_the_lines_around_it(
    make: Callable[..., TestClient],
) -> None:
    llm = answer_llm()
    client = make(llm)
    sign_in(client)
    body = explain(client, "Berakhot 2a:3").json()
    refs = [x["ref"] for x in body["sources"]]
    commentary = [r for r in refs if r.startswith(("Rashi on Berakhot 2a:3:", "Tosafot on Berakhot 2a:3:"))]
    around = [r for r in refs if r.startswith("Berakhot 2a:") and r != "Berakhot 2a:3"]
    assert commentary and around
    assert refs == ["Berakhot 2a:3", *commentary, *around]  # and nothing searched for "explain this line"
    assert set(around) <= {f"Berakhot 2a:{n}" for n in (1, 2, 4, 5)}
    assert [x["index"] for x in body["sources"]] == list(range(len(refs)))
    sent = llm.answer_requests[-1]
    assert "Explain mode" in sent["system"] and "Chavruta mode" not in sent["system"]
    no_line = {"question": "x", "mode": "explain"}
    assert client.post("/api/ask", json=no_line, headers=H).status_code == 422


def test_explain_a_line_of_a_daf_read_from_sefaria(make: Callable[..., TestClient]) -> None:
    client = make()
    sign_in(client)
    body = explain(client, "Shabbat 2a:2").json()
    assert [x["ref"] for x in body["sources"]] == [
        "Shabbat 2a:2",
        "Rashi on Shabbat 2a:2:1",
        "Tosafot on Shabbat 2a:2:1",
        "Shabbat 2a:1",
    ]
    assert all(x["fetched"] for x in body["sources"])
    assert explain(client, "Shabbat 2a:9").status_code == 422


def test_a_later_question_on_an_explained_line_keeps_the_line_and_searches_the_library(
    make: Callable[..., TestClient],
) -> None:
    llm = answer_llm()
    client = make(llm)
    sign_in(client)
    for line in ("Berakhot 2a:3", "Shabbat 2a:2"):
        first = explain(client, line).json()
        # the history sends it as an ordinary question; the conversation knows better
        later = client.post(
            "/api/ask",
            json={"question": "מאימתי קורין את שמע", "conversation_id": first["conversation_id"]},
            headers=H,
        ).json()
        refs = [x["ref"] for x in later["sources"]]
        same = [x["ref"] for x in first["sources"]]
        assert refs[: len(same)] == same and len(same) < len(refs) <= len(same) + 4
        assert len(set(refs)) == len(refs)
        assert "Explain mode" in llm.answer_requests[-1]["system"]


def test_an_explained_line_is_kept_for_its_reader_and_opens_without_the_model(
    make: Callable[..., TestClient],
) -> None:
    llm = answer_llm()
    client = make(llm)
    sign_in(client)
    latest = explain(client, "Shabbat 2a:2").json()["conversation_id"]
    asked = len(llm.answer_requests)
    kept = client.get("/api/sugya", params={"ref": "Shabbat 2a"}).json()["explained"]
    assert kept == {"Shabbat 2a:2": latest}
    again = client.get(f"/api/conversations/{latest}").json()
    assert again["mode"] == "explain" and again["messages"][1]["answer"]["status"] == "answered"
    assert len(llm.answer_requests) == asked
    assert "Shabbat 2a:2" not in client.get("/api/sugya", params={"ref": "Berakhot 2a"}).json()["explained"]
    other = make()
    sign_in(other, "admin", ADMIN_PW)
    assert other.get("/api/sugya", params={"ref": "Shabbat 2a"}).json()["explained"] == {}


def test_a_line_already_explained_is_answered_from_what_was_kept(make: Callable[..., TestClient]) -> None:
    """The connection dropped, the server finished, and "try again" was pressed: one explanation."""
    llm = answer_llm()
    client = make(llm)
    sign_in(client)
    first = explain(client, "Shabbat 2a:2")
    requests = len(llm.requests)
    again = explain(client, "Shabbat 2a:2")
    assert again.status_code == 200 and again.json() == first.json()
    assert len(llm.requests) == requests  # not even the classifier was asked
    explained = [c for c in client.get("/api/conversations").json() if c["mode"] == "explain"]
    assert [c["anchor_ref"] for c in explained] == ["Shabbat 2a:2"]
    # another line, a later question on this one, and another reader are asked as ever
    assert explain(client, "Shabbat 2a:1").json()["conversation_id"] != first.json()["conversation_id"]
    assert len(llm.answer_requests) == 2
    explain(client, "Shabbat 2a:2", conversation_id=first.json()["conversation_id"])
    assert len(llm.answer_requests) == 3
    other = make(llm)
    sign_in(other, "admin", ADMIN_PW)
    explain(other, "Shabbat 2a:2")
    assert len(llm.answer_requests) == 4


def test_a_line_that_was_not_explained_is_not_kept_as_explained(make: Callable[..., TestClient]) -> None:
    """A refusal is stored in the history, but it explains nothing: the line is not marked, and asking
    again asks. A later question that was answered does not make an explanation of it either."""
    llm = answer_llm()
    llm.cls = classification(manipulation=True)
    client = make(llm)
    sign_in(client)
    refused = explain(client, "Shabbat 2a:2").json()
    assert refused["status"] == "refused"

    def explained() -> Any:
        return client.get("/api/sugya", params={"ref": "Shabbat 2a"}).json()["explained"]

    assert explained() == {}
    llm.cls = classification()
    later = {"question": "מה זה מתני׳?", "conversation_id": refused["conversation_id"]}
    assert client.post("/api/ask", json=later, headers=H).json()["status"] == "answered"
    assert explained() == {}
    again = explain(client, "Shabbat 2a:2").json()
    assert again["status"] == "answered"
    assert explained() == {"Shabbat 2a:2": again["conversation_id"]}


class SlowLLM(ScriptedLLM):
    """Holds every answer back until it is released, as a model that takes its time."""

    def __init__(self) -> None:
        scripted = answer_llm()
        super().__init__(scripted.cls, scripted.blocks)
        self.release = threading.Event()
        self.started = threading.Semaphore(0)

    def create(self, request: dict[str, Any]) -> dict[str, Any]:
        response = super().create(request)
        if "haiku" not in request["model"]:
            self.started.release()
            assert self.release.wait(20)
        return response


def until_one_waits_for_a_lock(sessions: sessionmaker[Session], how_many: int = 1) -> None:
    """Returns once some connection waits for a row that another holds (or as many as `how_many`)."""
    waiting = text("SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock'")
    for _ in range(500):
        with sessions() as s:
            if (s.scalar(waiting) or 0) >= how_many:
                return
        time.sleep(0.01)
    raise AssertionError("nothing waited for the lock")


def same_account(client: TestClient) -> TestClient:
    """The same app and the same session, for a request sent at the same time."""
    other = TestClient(client.app)
    other.cookies.update(client.cookies)
    return other


def test_a_line_asked_again_while_it_is_being_explained_waits_for_that_explanation(
    make: Callable[..., TestClient],
) -> None:
    llm = SlowLLM()
    client = make(llm)
    sign_in(client)
    with ThreadPoolExecutor() as pool:
        first = pool.submit(explain, client, "Shabbat 2a:2")
        assert llm.started.acquire(timeout=20)
        again = [pool.submit(explain, same_account(client), "Shabbat 2a:2") for _ in range(4)]
        # two may wait for the first; more than that are told so at once, and hold nothing
        deadline = time.monotonic() + 20
        while sum(a.done() for a in again) < 2 and time.monotonic() < deadline:
            time.sleep(0.02)
        busy = [a for a in again if a.done()]
        assert [a.result().status_code for a in busy] == [409, 409]
        llm.release.set()
        kept = first.result().json()
        assert [a.result().json() for a in again if a not in busy] == [kept, kept]
    assert len(llm.answer_requests) == 1


def send_question(client: TestClient, question: str = "שמע ישראל", **more: Any) -> Any:
    """A question as the app sends it, with the id it gives each question."""
    body = {"question": question, "request_id": uuid.uuid4().hex, **more}
    return client.post("/api/ask", json=body, headers=H)


def test_a_question_sent_again_with_its_id_gets_the_answer_it_already_has(
    make: Callable[..., TestClient],
) -> None:
    """The connection dropped after the server answered, and "try again" was pressed on the Ask screen."""
    llm = answer_llm()
    client = make(llm)
    sign_in(client)
    mine = uuid.uuid4().hex
    first = send_question(client, request_id=mine).json()
    assert first["status"] == "answered"
    assert send_question(client, request_id=mine).json() == first
    cid = first["conversation_id"]
    later = uuid.uuid4().hex
    second = send_question(client, "ומה הלאה?", conversation_id=cid, request_id=later).json()
    assert send_question(client, "ומה הלאה?", conversation_id=cid, request_id=later).json() == second
    assert send_question(client, request_id=mine).json() == first  # and not what came after it
    assert len(llm.answer_requests) == 2
    kept = client.get(f"/api/conversations/{cid}").json()["messages"]
    assert [m["role"] for m in kept] == ["user", "assistant"] * 2
    assert [m["answer"] is None for m in kept] == [True, False] * 2  # the id is not an answer

    # the same words with another id, or with none, are another question; and an id is one's own
    assert send_question(client).json()["conversation_id"] != cid
    assert client.post("/api/ask", json={"question": "שמע ישראל"}, headers=H).status_code == 200
    admin = make(llm)
    sign_in(admin, "admin", ADMIN_PW)
    assert send_question(admin, request_id=mine).json()["conversation_id"] != cid
    assert len(llm.answer_requests) == 5
    assert send_question(client, request_id="x' OR 1=1").status_code == 422


def test_a_question_refused_is_also_answered_once(make: Callable[..., TestClient]) -> None:
    """A refusal is an answer: the same question again brings it, a line to explain too."""
    llm = ScriptedLLM(classification(scope="out_of_scope", kind="other"))
    client = make(llm)
    sign_in(client)
    for more in ({}, {"mode": "explain", "anchor_ref": "Berakhot 2a:2"}):
        body = {"request_id": uuid.uuid4().hex, **more}
        first = send_question(client, "What is the capital of France?", **body).json()
        assert first["status"] == "refused"
        n = len(llm.requests)
        assert send_question(client, "What is the capital of France?", **body).json() == first
        assert len(llm.requests) == n


def test_a_question_that_failed_is_asked_again_under_the_same_id(
    make: Callable[..., TestClient], tmp_path: Path
) -> None:
    client = make(RecordingLLM(tmp_path, Mode.REPLAY))
    sign_in(client)
    mine = uuid.uuid4().hex
    assert send_question(client, request_id=mine).status_code == 503
    client.app.state.chavruta.bot.llm = answer_llm()  # type: ignore[attr-defined]
    assert send_question(client, request_id=mine).json()["status"] == "answered"


def test_no_connection_to_the_database_is_held_while_the_model_or_sefaria_answers(
    make: Callable[..., TestClient], loaded: sessionmaker[Session]
) -> None:
    """There are 20 of them, and an anatomy takes a minute to write."""
    pool: Any = loaded.kw["bind"].pool
    held: list[tuple[str, int]] = []

    class Watched(ScriptedLLM):
        def create(self, request: dict[str, Any]) -> dict[str, Any]:
            held.append(("model", pool.checkedout()))
            return super().create(request)

    def handler(request: httpx2.Request) -> httpx2.Response:
        held.append((request.url.path, pool.checkedout()))
        return sefaria_handler(request)

    scripted = answer_llm()
    client = make(Watched(scripted.cls, scripted.blocks))
    transport = httpx2.MockTransport(handler)
    client.app.state.chavruta.sefaria.client = httpx2.Client(transport=transport)  # type: ignore[attr-defined]
    sign_in(client, "admin", ADMIN_PW)  # whose calls are not counted, and so commit nothing by the way

    def post(path: str, **body: Any) -> Any:
        before = len(held)
        r = client.post(path, json=body, headers=H)
        assert len(held) > before, path
        return r.json()

    first = post("/api/ask", question="הסבירי", mode="explain", anchor_ref="Shabbat 2a:2")
    post("/api/ask", question="ולמה?", conversation_id=first["conversation_id"])
    post("/api/ask", question="ומה כאן?", mode="chavruta", anchor_ref="Shabbat 2a:1")
    post("/api/cards/suggest", unit="Shabbat 2a:1")
    with loaded() as s:
        s.execute(delete(AnatomyRow).where(AnatomyRow.ref == "Shabbat 2a"))
        s.commit()
    post("/api/anatomy", ref="Shabbat 2a")
    plan = client.post("/api/plans", json={"kind": "daf_yomi"}, headers=H).json()
    path = f"/api/plans/{plan['id']}"
    assert client.get(f"{path}/today").json()["units"] == [{"ref": "Berakhot 2", "done": False}]
    assert client.post(f"{path}/progress", json={"unit": "Berakhot 2"}, headers=H).status_code == 204
    client.delete(path, headers=H)
    assert len([x for x, _ in held if "calendars" in x]) == 2
    assert {n for _, n in held} == {0}, held


def test_a_question_sent_again_while_it_is_being_answered_waits_for_that_answer(
    make: Callable[..., TestClient],
) -> None:
    llm = SlowLLM()
    client = make(llm)
    sign_in(client)
    mine = uuid.uuid4().hex
    with ThreadPoolExecutor() as pool:
        first = pool.submit(send_question, client, request_id=mine)
        assert llm.started.acquire(timeout=20)
        again = [pool.submit(send_question, same_account(client), request_id=mine) for _ in range(3)]
        deadline = time.monotonic() + 20
        while not any(a.done() for a in again) and time.monotonic() < deadline:
            time.sleep(0.02)
        (busy,) = [a for a in again if a.done()]
        assert (busy.result().status_code, busy.result().json()["reason"]) == (409, "still_answering")
        # another question of the same account does not wait for this one
        other = pool.submit(send_question, same_account(client))
        assert llm.started.acquire(timeout=20)
        llm.release.set()
        kept = first.result().json()
        assert [a.result().json() for a in again if a is not busy] == [kept, kept]
        assert other.result().json()["conversation_id"] != kept["conversation_id"]
    assert len(llm.answer_requests) == 2


def test_a_question_that_gets_no_answer_leaves_no_empty_conversation(
    make: Callable[..., TestClient], tmp_path: Path
) -> None:
    client = make(RecordingLLM(tmp_path, Mode.REPLAY))  # no key, and nothing recorded
    sign_in(client)
    before = client.get("/api/conversations").json()
    assert explain(client, "Berakhot 2a:1").status_code == 503
    assert client.post("/api/ask", json={"question": "שמע ישראל"}, headers=H).status_code == 503
    assert client.get("/api/conversations").json() == before


def test_without_a_key_unrecorded_questions_get_a_clear_503(
    make: Callable[..., TestClient], tmp_path: Path
) -> None:
    client = make(RecordingLLM(tmp_path, Mode.REPLAY))
    sign_in(client)
    r = client.post("/api/ask", json={"question": "שמע ישראל"}, headers=H)
    assert r.status_code == 503
    assert "No API key" in r.json()["detail"]
    with pytest.raises(MissingRecordingError):
        RecordingLLM(tmp_path, Mode.REPLAY).create({"model": "m"})


def test_conversations_are_private(make: Callable[..., TestClient]) -> None:
    learner = make()
    sign_in(learner)
    cid = learner.post("/api/ask", json={"question": "שמע ישראל"}, headers=H).json()["conversation_id"]
    admin = make()
    sign_in(admin, "admin", ADMIN_PW)
    assert admin.get(f"/api/conversations/{cid}").status_code == 404
    assert (
        admin.post("/api/ask", json={"question": "q", "conversation_id": cid}, headers=H).status_code == 404
    )


# ---- texts, notes, cards, plans ---------------------------------------------------------------------


def test_sugya_view_aligns_commentaries_to_segments(make: Callable[..., TestClient]) -> None:
    client = make()
    sign_in(client)
    body = client.get("/api/sugya", params={"ref": "Berakhot 2a"}).json()
    first = body["segments"][0]
    assert first["ref"] == "Berakhot 2a:1"
    assert {t["language"] for t in first["texts"]} == {"he", "en"}
    works = {c["work"] for s in body["segments"] for c in s["commentary"]}
    assert works == {"Rashi on Berakhot", "Tosafot on Berakhot"}
    assert all(
        c["ref"].split(":")[1] == s["ref"].split(":")[1] for s in body["segments"] for c in s["commentary"]
    )
    assert {a["license"] for a in body["attribution"]} <= {"Public Domain", "CC-BY", "CC-BY-SA"}
    assert client.get("/api/sugya", params={"ref": "Deuteronomy 99"}).status_code == 404
    assert client.get("/api/sugya", params={"ref": "<script>"}).status_code == 422


def test_any_daf_of_the_bavli_is_read_from_sefaria_in_open_versions(make: Callable[..., TestClient]) -> None:
    client = make()
    sign_in(client)
    body = client.get("/api/sugya", params={"ref": "Shabbat 2"}).json()  # a whole daf: its first amud
    assert (body["ref"], body["work"], body["source"]) == ("Shabbat 2a", "Shabbat", "sefaria")
    assert [s["ref"] for s in body["segments"]] == ["Shabbat 2a:1", "Shabbat 2a:2"]
    assert [c["work"] for c in body["segments"][1]["commentary"]] == [
        "Rashi on Shabbat",
        "Tosafot on Shabbat",
    ]
    assert {a["license"] for a in body["attribution"]} == {"CC-BY-SA", "Public Domain"}
    assert {x["license"] for x in body["skipped"]} == {"CC-BY-NC"}
    assert (body["previous"], body["next"]) == ("Berakhot 64a", "Shabbat 2b")
    note = {"ref": "Shabbat 2a:1", "body": "שתים שהן ארבע"}
    assert client.post("/api/notes", json=note, headers=H).status_code == 201
    assert client.get("/api/sugya", params={"ref": "Shabbat 2a"}).json()["notes"][0]["body"] == note["body"]
    card = {"ref": "Shabbat 2a:1", "front": "כמה יציאות?", "back": "שתים שהן ארבע"}
    assert client.post("/api/cards", json=card, headers=H).status_code == 201
    library = client.get("/api/sugya", params={"ref": "Berakhot 2a"}).json()
    assert library["source"] == "library" and library["skipped"] == []
    assert client.get("/api/sugya", params={"ref": "Shabbat 3a"}).status_code == 404  # no open text
    assert client.get("/api/sugya", params={"ref": "Genesis 99"}).status_code == 404
    shas = client.get("/api/shas").json()
    assert len(shas["tractates"]) == 37 and shas["library"] == ["Berakhot"]


def test_a_daf_sefaria_cannot_serve_is_a_502(loaded: sessionmaker[Session]) -> None:
    client = build(loaded, answer_llm())
    state: AppState = client.app.state.chavruta  # type: ignore[attr-defined]

    def down(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("refused", request=request)

    state.sefaria = SefariaClient(client=httpx2.Client(transport=httpx2.MockTransport(down)), min_interval=0)
    sign_in(client)
    assert client.get("/api/sugya", params={"ref": "Shabbat 2a"}).status_code == 502
    assert client.get("/api/sugya", params={"ref": "Berakhot 2a"}).status_code == 200  # the library's own
    ask = {"question": "x", "mode": "chavruta", "anchor_ref": "Shabbat 2a:1"}
    assert client.post("/api/ask", json=ask, headers=H).status_code == 502
    stored = client.get("/api/conversations").json()
    assert not any(c["anchor_ref"] == "Shabbat 2a:1" for c in stored)  # nothing stored for a failed read


def test_chavruta_mode_on_a_line_of_a_daf_read_from_sefaria(make: Callable[..., TestClient]) -> None:
    llm = answer_llm()
    client = make(llm)
    sign_in(client)
    first = client.post(
        "/api/ask",
        json={"question": "Let's learn", "mode": "chavruta", "anchor_ref": "Shabbat 2a:2"},
        headers=H,
    ).json()
    assert first["sources"][0]["ref"] == "Shabbat 2a:2" and first["sources"][0]["fetched"] is True
    client.post(
        "/api/ask", json={"question": "And then?", "conversation_id": first["conversation_id"]}, headers=H
    )
    sent = llm.answer_requests[-1]["messages"][-1]["content"]
    anchor = next(b for b in sent if b.get("type") == "search_result")
    assert anchor["title"].startswith("Shabbat 2a:2") and anchor["content"][0]["text"] == GEMARA_HE[1]
    missing = {"question": "x", "mode": "chavruta", "anchor_ref": "Shabbat 2a:9"}
    assert client.post("/api/ask", json=missing, headers=H).status_code == 422


def test_links_are_grouped_and_marked_when_in_the_library(make: Callable[..., TestClient]) -> None:
    client = make()
    sign_in(client)
    body = client.get("/api/links", params={"ref": "Berakhot 2a"}).json()
    assert set(body["groups"]) == {"Commentary", "Tanakh", "Talmud"}
    assert body["groups"]["Commentary"][0]["in_library"] is True
    assert body["groups"]["Tanakh"][0]["in_library"] is False


def test_a_word_is_looked_up_in_open_dictionaries(make: Callable[..., TestClient]) -> None:
    client = make(guest_reading=False)  # what a guest may look up is in test_guests.py
    assert client.get("/api/words", params={"word": "אמר", "ref": "Berakhot 2a:1"}).status_code == 401
    sign_in(client)
    body = client.get("/api/words", params={"word": "וְאָמַר", "ref": "Berakhot 2a:1"}).json()
    assert body["letters"] == "ואמר" and body["entries"] == []  # the fixture knows only אמר
    body = client.get("/api/words", params={"word": "אָמַר", "ref": "Berakhot 2a:1"}).json()
    assert body["entries"][0]["lexicon"] == "Jastrow Dictionary"
    assert {"lexicon": "Klein Dictionary", "license": "CC-BY-NC"} in body["skipped"]
    assert client.get("/api/words", params={"word": "say", "ref": "Berakhot 2a:1"}).status_code == 422
    short = client.get("/api/words", params={"word": 'א"ל', "ref": "Berakhot 2a:1"}).json()
    assert short["abbreviation"] is True and short["entries"] == []


def test_a_word_is_looked_up_only_in_a_passage_the_app_can_open(make: Callable[..., TestClient]) -> None:
    client = make()
    sign_in(client)
    for ref in ("Shabbat 2a:1", "Rashi on Shabbat 2a:1:1", "Tosafot on Berakhot 2a:1:1"):
        assert client.get("/api/words", params={"word": "אמר", "ref": ref}).status_code == 200, ref
    for ref in ("Mishneh Torah, Reading the Shema 1:1", "Deuteronomy 6:4"):  # the library's own names
        assert client.get("/api/words", params={"word": "אמר", "ref": ref}).status_code == 200, ref
    for ref in (
        "Nowhere 1:1",
        "Berakhot 99a:1",
        "Shabbat 2a:anything",
        "Shabbat 2a:1:1",
        "Shabbat 2a:0",
        "Shabbat 2a:01",
        "Shabbat 2a:1234",
        "Shabbat 2a:",
        "Shabbat 2a",
        "Shabbat 2:1",
        "Shabbat 2a:1-2",
        "Shabbat  2a:1",
        "Rashi on Shabbat 2a:1",
        "Rashi on Shabbat 2a:1:x",
        "Rashi on Rashi on Shabbat 2a:1:1",
        "Meiri on Shabbat 2a:1:1",
    ):
        assert client.get("/api/words", params={"word": "אמר", "ref": ref}).status_code == 422, ref


def test_notes_crud_and_privacy(make: Callable[..., TestClient]) -> None:
    client = make()
    sign_in(client)
    note = client.post(
        "/api/notes", json={"ref": "Berakhot 2a:1", "body": "ערבית לפני שחרית"}, headers=H
    ).json()
    assert client.get("/api/sugya", params={"ref": "Berakhot 2a"}).json()["notes"][0]["id"] == note["id"]
    edited = client.put(
        f"/api/notes/{note['id']}", json={"ref": "Berakhot 2a:1", "body": "edited"}, headers=H
    )
    assert edited.json()["body"] == "edited"
    # a note is its writer's alone: to anyone else, an admin included, there is no such note
    other = make()
    sign_in(other, "admin", ADMIN_PW)
    assert other.get("/api/notes").json() == []
    meddled = other.put(
        f"/api/notes/{note['id']}", json={"ref": "Berakhot 2a:1", "body": "not mine"}, headers=H
    )
    assert meddled.status_code == 404
    assert other.delete(f"/api/notes/{note['id']}", headers=H).status_code == 404
    assert {n["id"]: n["body"] for n in client.get("/api/notes").json()}[note["id"]] == "edited"
    # neither may a guest, with no account at all
    guest = make()
    assert (
        guest.put(
            f"/api/notes/{note['id']}", json={"ref": "Berakhot 2a:1", "body": "x"}, headers=H
        ).status_code
        == 401
    )
    assert guest.delete(f"/api/notes/{note['id']}", headers=H).status_code == 401
    assert client.delete(f"/api/notes/{note['id']}", headers=H).status_code == 204
    assert client.delete("/api/notes/99999999999", headers=H).status_code == 404


def test_a_note_sent_again_because_its_answer_was_lost_is_written_once(
    make: Callable[..., TestClient],
) -> None:
    client = make()
    sign_in(client)

    def mine(c: TestClient) -> list[int]:
        return [n["id"] for n in c.get("/api/notes", params={"ref": "Berakhot 2b:3"}).json()]

    note = {"ref": "Berakhot 2b:3", "body": "לברר", "request_id": uuid.uuid4().hex}
    first = client.post("/api/notes", json=note, headers=H)
    again = client.post("/api/notes", json=note, headers=H)
    assert (first.status_code, again.status_code) == (201, 201)
    assert again.json() == first.json()
    assert mine(client) == [first.json()["id"]]
    # what was changed since is not put back by the late repetition
    path = f"/api/notes/{first.json()['id']}"
    assert client.put(path, json={**note, "body": "לברר היום"}, headers=H).json()["body"] == "לברר היום"
    assert client.post("/api/notes", json=note, headers=H).json()["body"] == "לברר היום"
    # another request is another note, and so is each one with no name, even with the same words
    other = client.post("/api/notes", json={**note, "request_id": uuid.uuid4().hex}, headers=H).json()
    unnamed = [
        client.post("/api/notes", json={"ref": note["ref"], "body": note["body"]}, headers=H).json()
        for _ in range(2)
    ]
    assert sorted(mine(client)) == sorted([first.json()["id"], other["id"], *(n["id"] for n in unnamed)])
    # the name belongs to its account: the same one from someone else is their own note
    admin = make()
    sign_in(admin, "admin", ADMIN_PW)
    theirs = admin.post("/api/notes", json={**note, "body": "of the admin"}, headers=H).json()
    assert theirs["body"] == "of the admin" and theirs["id"] not in mine(client)
    # a note that was deleted is written again when it is asked for again
    assert client.delete(path, headers=H).status_code == 204
    back = client.post("/api/notes", json=note, headers=H).json()
    assert back["body"] == "לברר" and back["id"] != first.json()["id"]
    # and the name has to look like one
    assert client.post("/api/notes", json={**note, "request_id": "x"}, headers=H).status_code == 422
    for c, ids in ((client, mine(client)), (admin, [theirs["id"]])):
        for i in ids:
            assert c.delete(f"/api/notes/{i}", headers=H).status_code == 204


def test_a_nul_in_a_text_is_dropped_wherever_it_is_stored(make: Callable[..., TestClient]) -> None:
    """PostgreSQL cannot store one, and a paste may bring one along: it was a 500."""
    client = make()
    sign_in(client)
    note = {"ref": "Berakhot 2a:1", "body": "ערבית\0 לפני שחרית"}
    saved = client.post("/api/notes", json=note, headers=H)
    assert saved.status_code == 201 and saved.json()["body"] == "ערבית לפני שחרית"
    path = f"/api/notes/{saved.json()['id']}"
    assert client.put(path, json=note, headers=H).json()["body"] == "ערבית לפני שחרית"
    assert client.delete(path, headers=H).status_code == 204
    assert client.post("/api/notes", json={**note, "body": "\0"}, headers=H).status_code == 422  # empty
    card = {"ref": "Berakhot 2a:1", "front": "מתי?\0", "back": "\0בערב"}
    made = client.post("/api/cards", json=card, headers=H).json()
    assert (made["front"], made["back"]) == ("מתי?", "בערב")
    assert client.delete(f"/api/cards/{made['id']}", headers=H).status_code == 204
    asked = client.post("/api/ask", json={"question": "שמע\0 ישראל"}, headers=H)
    assert asked.status_code == 200
    kept = client.get(f"/api/conversations/{asked.json()['conversation_id']}").json()
    assert kept["messages"][0]["text"] == "שמע ישראל"
    who = {"username": "nobody\0", "password": "a-password\0"}
    assert client.post("/api/session", json=who, headers=H).status_code == 401
    # a password is taken as it was typed, a new one too: it would not open the account otherwise
    chosen = PasswordIn(current="the-old\0one", new_password="the-new\0one")
    assert (chosen.current, chosen.new_password) == ("the-old\0one", "the-new\0one")


def test_cards_are_scheduled_by_sm2(make: Callable[..., TestClient]) -> None:
    client = make()
    sign_in(client)
    card = client.post(
        "/api/cards",
        json={"ref": "Mishnah Berakhot 1:1", "front": "Until when?", "back": "Midnight"},
        headers=H,
    ).json()
    assert card["id"] in [c["id"] for c in client.get("/api/cards", params={"due": True}).json()]
    reviewed = client.post(f"/api/cards/{card['id']}/review", json={"grade": 4}, headers=H).json()
    assert reviewed["interval"] == 1
    assert reviewed["due"] == "2027-04-21"
    assert card["id"] not in [c["id"] for c in client.get("/api/cards", params={"due": True}).json()]
    assert client.post(f"/api/cards/{card['id']}/review", json={"grade": 9}, headers=H).status_code == 422
    nowhere = client.post("/api/cards", json={"ref": "Genesis 99:1", "front": "q", "back": "a"}, headers=H)
    assert nowhere.status_code == 422


def test_card_suggestions_carry_the_passage_reference_set_by_code(make: Callable[..., TestClient]) -> None:
    class CardLLM(ScriptedLLM):
        def create(self, request: dict[str, Any]) -> dict[str, Any]:
            cards = {
                "cards": [
                    {"front": "Who says until midnight?", "back": "The Sages"},
                    {"front": " ", "back": "x"},
                ]
            }
            return {"stop_reason": "end_turn", "content": [{"type": "text", "text": json.dumps(cards)}]}

    client = make(CardLLM(classification()))
    sign_in(client)
    cards = client.post("/api/cards/suggest", json={"unit": "Mishnah Berakhot 1:1"}, headers=H).json()
    assert cards == [
        {"ref": "Mishnah Berakhot 1:1", "front": "Who says until midnight?", "back": "The Sages"}
    ]


def test_work_plan_and_daf_yomi(make: Callable[..., TestClient]) -> None:
    client = make()
    sign_in(client)
    plan = client.post(
        "/api/plans",
        json={"kind": "work", "work_title": "Deuteronomy", "per_day": 1, "start_date": "2027-04-20"},
        headers=H,
    ).json()
    today = client.get(f"/api/plans/{plan['id']}/today").json()
    assert today["units"] == [{"ref": "Deuteronomy 6", "done": False}]
    client.post(f"/api/plans/{plan['id']}/progress", json={"unit": "Deuteronomy 6"}, headers=H)
    assert client.get(f"/api/plans/{plan['id']}/today").json()["done"] == 1
    daf = client.get("/api/daf-yomi").json()
    assert daf == {
        "date": "2027-04-20",
        "ref": "Berakhot 2",
        "in_library": True,
        "open": "Berakhot 2a",
        "url": "https://www.sefaria.org/Berakhot_2",
    }
    bad = client.post("/api/plans", json={"kind": "work", "work_title": "Nowhere"}, headers=H)
    assert bad.status_code == 422
    stranger = client.post(f"/api/plans/{plan['id']}/progress", json={"unit": "Genesis 1"}, headers=H)
    assert stranger.status_code == 422  # progress only for units of the plan


# ---- corpus management --------------------------------------------------------------------------------


def test_corpus_dashboard_is_admin_only_and_shows_licenses(make: Callable[..., TestClient]) -> None:
    learner = make()
    sign_in(learner)
    assert learner.get("/api/corpus").status_code == 403
    admin = make()
    sign_in(admin, "admin", ADMIN_PW)
    body = admin.get("/api/corpus").json()
    berakhot = next(w for w in body["works"] if w["title"] == "Berakhot")
    assert {(v["language"], v["license"], v["included"]) for v in berakhot["versions"]} == {
        ("he", "CC-BY-SA", True),
        ("en", "Public Domain", True),
    }
    assert berakhot["embedded"] == "28/28"


def test_disabling_a_work_removes_it_from_retrieval(make: Callable[..., TestClient]) -> None:
    admin = make()
    sign_in(admin, "admin", ADMIN_PW)
    work = next(w for w in admin.get("/api/corpus").json()["works"] if w["title"] == "Deuteronomy")
    before = admin.get("/api/corpus").json()["library"]["chunks"]
    r = admin.post(f"/api/corpus/works/{work['id']}/enabled", json={"enabled": False}, headers=H)
    try:
        assert r.json()["library"]["chunks"] == before - 50
        assert admin.get("/api/sugya", params={"ref": "Deuteronomy 6"}).status_code == 404
    finally:
        admin.post(f"/api/corpus/works/{work['id']}/enabled", json={"enabled": True}, headers=H)


def test_strictness_is_configurable_by_the_admin(make: Callable[..., TestClient]) -> None:
    admin = make()
    sign_in(admin, "admin", ADMIN_PW)
    assert admin.post("/api/corpus/strictness", json={"strictness": "strict"}, headers=H).json() == {
        "strictness": "strict"
    }
    assert admin.get("/api/corpus").json()["strictness"] == "strict"
    assert admin.post("/api/corpus/strictness", json={"strictness": "anything"}, headers=H).status_code == 422


# ---- Shabbat and Yom Tov -----------------------------------------------------------------------------


def test_closed_on_yom_tov_in_the_backend(make: Callable[..., TestClient]) -> None:
    client = make(now=PESACH)
    status = client.get("/api/status").json()
    assert status["closed"] is True
    assert status["reason"] == "Pesach I"
    assert client.get("/api/health").status_code == 200
    for method, path in (
        ("GET", "/api/me"),
        ("POST", "/api/session"),
        ("POST", "/api/ask"),
        ("GET", "/api/sugya?ref=Berakhot%202a"),
        ("GET", "/api/corpus"),
    ):
        r = client.request(method, path, headers=H, json={})
        assert r.status_code == 423, path
        assert r.json()["until"].startswith("2027-04-22T19:51")


def test_closing_can_be_forced_for_a_demo_but_not_disabled(make: Callable[..., TestClient]) -> None:
    client = make(closing="closed")
    assert client.get("/api/status").json()["closed"] is True
    with pytest.raises(ValueError, match="closing"):
        Settings(closing="open")


def test_sefaria_outage_is_a_502_not_a_500(loaded: sessionmaker[Session]) -> None:
    client = build(loaded, answer_llm())
    state: AppState = client.app.state.chavruta  # type: ignore[attr-defined]

    def down(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("refused", request=request)

    state.sefaria = SefariaClient(client=httpx2.Client(transport=httpx2.MockTransport(down)), min_interval=0)
    sign_in(client)
    assert client.get("/api/links", params={"ref": "Berakhot 2a"}).status_code == 502
    assert client.get("/api/words", params={"word": "אמר", "ref": "Berakhot 2a:1"}).status_code == 502
    assert client.get("/api/daf-yomi").json()["ref"] is None


def test_ingest_rechecks_licenses_in_a_snapshot(loaded: sessionmaker[Session]) -> None:
    from chavruta.corpus import BY_TITLE, Chunk
    from chavruta.ingest import store_chunks

    closed = Chunk(
        "Genesis 1:1", "Genesis", "Tanakh", "en", "NC Edition", "CC-BY-NC", "In the beginning", "Genesis 1", 0
    )
    with loaded() as s:
        assert store_chunks(s, BY_TITLE["Genesis"], [closed], []) == 0
        s.rollback()


def test_database_password_comes_from_a_file(tmp_path: Path) -> None:
    secret = tmp_path / "db_password"
    secret.write_text("p@ss/word\n", encoding="utf-8")
    s = Settings(database_url="postgresql+psycopg://chavruta@db:5432/chavruta", db_password_file=str(secret))
    assert s.dsn() == "postgresql+psycopg://chavruta:p%40ss%2Fword@db:5432/chavruta"
    assert s.db_host == "db"


def test_vectors_from_another_model_are_refused(loaded: sessionmaker[Session]) -> None:
    from sqlalchemy import select, update

    from chavruta.db import ChunkRow
    from chavruta.embeddings import CHOSEN_MODEL
    from chavruta.library import EmbeddingMismatchError, check_embeddings

    check_embeddings(loaded)  # the test library is consistent
    with loaded() as s:
        first = s.scalars(select(ChunkRow.id).limit(1)).one()
        s.execute(update(ChunkRow).where(ChunkRow.id == first).values(embedding_model="bge-m3"))
        s.commit()
    try:
        with pytest.raises(EmbeddingMismatchError, match="bge-m3"):
            check_embeddings(loaded)
    finally:
        with loaded() as s:
            s.execute(update(ChunkRow).where(ChunkRow.id == first).values(embedding_model=CHOSEN_MODEL))
            s.commit()


def test_shipped_vectors_are_loaded_by_reference(loaded: sessionmaker[Session], tmp_path: Path) -> None:
    import numpy as np
    from sqlalchemy import func, select, update

    from chavruta.db import ChunkRow
    from chavruta.embeddings import CHOSEN_MODEL, EMBEDDING_DIM
    from chavruta.ingest import load_vectors_file

    with loaded() as s:
        row = s.execute(select(ChunkRow.id, ChunkRow.ref, ChunkRow.language).limit(1)).one()
        version = s.scalar(select(ChunkRow.version_id).where(ChunkRow.id == row.id))
        from chavruta.db import Version

        title = s.scalar(select(Version.title).where(Version.id == version))
        s.execute(update(ChunkRow).where(ChunkRow.id == row.id).values(embedding=None))
        s.commit()
        vec = np.full((1, EMBEDDING_DIM), 0.5, dtype=np.float16)
        path = tmp_path / "v.npz"
        np.savez_compressed(path, ids=np.array([f"{row.ref}|{row.language}|{title}"]), vectors=vec)
        assert load_vectors_file(s, path, CHOSEN_MODEL) == 1
        assert s.scalar(select(func.count()).select_from(ChunkRow).where(ChunkRow.embedding.is_(None))) == 0
