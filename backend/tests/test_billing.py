"""Subscriptions: the free plan's quota, what needs a subscription, sign-up, and Paddle's webhook and
checkout, through the HTTP API on PostgreSQL. Paddle is a mock transport; no request leaves."""

from __future__ import annotations

import hashlib
import hmac
import json
import time
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
from typing import Any

import httpx2
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from chavruta.billing import Paddle, QuotaExceededError, release_call, reserve_call, verify_signature
from chavruta.db import AiUsage, User
from chavruta.llm import Mode, RecordingLLM
from tests.test_anatomy import AnatomyLLM, no_anatomies  # noqa: F401 (a fixture)
from tests.test_api import (
    ADMIN_PW,
    WEEKDAY,
    H,
    SlowLLM,
    answer_llm,
    build,
    same_account,
    sign_in,
    until_one_waits_for_a_lock,
)

pytestmark = pytest.mark.db

SECRET = "pdl_ntfset_test_secret"
Q = {"question": "שמע ישראל"}


@pytest.fixture
def make(loaded: sessionmaker[Session]) -> Callable[..., TestClient]:
    def _make(llm: Any = None, **kw: Any) -> TestClient:
        kw.setdefault("billing", True)
        kw.setdefault("signup", True)
        kw.setdefault("paddle_webhook_secret", SECRET)
        return build(loaded, llm or answer_llm(), **kw)

    return _make


def new_account(client: TestClient) -> dict[str, Any]:
    """A fresh account for each test: the tests share one database and one day."""
    name = f"u{uuid.uuid4().hex[:12]}"
    r = client.post("/api/signup", json={"username": name, "password": "a-good-password"}, headers=H)
    assert r.status_code == 200, r.text
    account: dict[str, Any] = r.json()
    return account


def signed(body: dict[str, Any], secret: str = SECRET, ts: int | None = None) -> tuple[bytes, dict[str, str]]:
    raw = json.dumps(body).encode()
    ts = ts if ts is not None else int(time.time())
    h1 = hmac.new(secret.encode(), f"{ts}:".encode() + raw, hashlib.sha256).hexdigest()
    return raw, {"Paddle-Signature": f"ts={ts};h1={h1}", "Content-Type": "application/json"}


def subscription_event(
    user_id: int,
    status: str = "active",
    at: str = "2027-04-20T08:00:00Z",
    kind: str = "subscription.activated",
) -> dict[str, Any]:
    return {
        "event_id": f"evt_{uuid.uuid4().hex}",
        "event_type": kind,
        "occurred_at": at,
        "data": {
            "id": f"sub_{user_id}",
            "customer_id": f"ctm_{user_id}",
            "status": status,
            "custom_data": {"user_id": str(user_id)},
            "current_billing_period": {
                "starts_at": "2027-04-20T08:00:00Z",
                "ends_at": "2027-05-20T08:00:00Z",
            },
        },
    }


# ---- plans and the free quota ----------------------------------------------------------------------


def test_with_billing_off_every_account_may_use_the_model(make: Callable[..., TestClient]) -> None:
    client = make(billing=False)
    sign_in(client)
    me = client.get("/api/me").json()
    assert me["subscriber"] is True and me["usage"] is None
    assert client.get("/api/status").json()["billing"] is False


def test_free_plan_has_a_daily_quota_counted_in_the_database(make: Callable[..., TestClient]) -> None:
    client = make(free_calls_per_day=2, free_calls_per_month=20)
    account = new_account(client)
    assert account["plan"] == "free" and account["subscriber"] is False
    assert account["usage"] == {"today": 0, "month": 0, "per_day": 2, "per_month": 20, "left": 2}
    for _ in range(2):
        assert client.post("/api/ask", json=Q, headers=H).status_code == 200
    r = client.post("/api/ask", json=Q, headers=H)
    assert r.status_code == 402
    assert "today's free questions are used up" in r.json()["detail"]
    assert client.get("/api/me").json()["usage"]["left"] == 0
    # a restart keeps the count: a new app on the same database
    again = make(free_calls_per_day=2, free_calls_per_month=20)
    again.cookies.update(client.cookies)
    assert again.post("/api/ask", json=Q, headers=H).status_code == 402


def test_free_plan_has_a_monthly_quota(make: Callable[..., TestClient]) -> None:
    client = make(free_calls_per_day=5, free_calls_per_month=1)
    new_account(client)
    assert client.post("/api/ask", json=Q, headers=H).status_code == 200
    r = client.post("/api/ask", json=Q, headers=H)
    assert r.status_code == 402 and "month" in r.json()["detail"]


def test_a_line_explained_is_one_free_question_and_is_refused_when_none_are_left(
    make: Callable[..., TestClient],
) -> None:
    llm = answer_llm()
    client = make(llm, free_calls_per_day=2, free_calls_per_month=20)
    new_account(client)
    line = {"question": "הסבירי את השורה", "mode": "explain", "anchor_ref": "Berakhot 2a:1"}
    first = client.post("/api/ask", json=line, headers=H)
    assert first.status_code == 200 and first.json()["status"] == "answered"
    assert client.get("/api/me").json()["usage"] == {
        "today": 1, "month": 1, "per_day": 2, "per_month": 20, "left": 1,
    }  # fmt: skip
    # opening the explanation again is reading: it costs nothing
    kept = client.get("/api/sugya", params={"ref": "Berakhot 2a"}).json()["explained"]["Berakhot 2a:1"]
    assert client.get(f"/api/conversations/{kept}").status_code == 200
    assert client.get("/api/me").json()["usage"]["left"] == 1
    # one quota for questions and explanations
    assert client.post("/api/ask", json=Q, headers=H).status_code == 200
    asked = len(llm.answer_requests)
    refused = client.post("/api/ask", json={**line, "anchor_ref": "Berakhot 2a:2"}, headers=H)
    assert refused.status_code == 402 and "free questions are used up" in refused.json()["detail"]
    assert len(llm.answer_requests) == asked
    assert "Berakhot 2a:2" not in client.get("/api/sugya", params={"ref": "Berakhot 2a"}).json()["explained"]


def test_a_failed_call_does_not_cost_a_question(make: Callable[..., TestClient], tmp_path: Path) -> None:
    client = make(RecordingLLM(tmp_path, Mode.REPLAY))
    new_account(client)
    assert client.post("/api/ask", json=Q, headers=H).status_code == 503
    assert client.get("/api/me").json()["usage"]["today"] == 0


def usage_today(client: TestClient) -> int:
    today: int = client.get("/api/me").json()["usage"]["today"]
    return today


def test_whatever_goes_wrong_a_call_with_no_answer_is_given_back(make: Callable[..., TestClient]) -> None:
    class Broken(AnatomyLLM):
        def create(self, request: dict[str, Any]) -> dict[str, Any]:
            raise ValueError("the model's answer could not be read")

    client = make(Broken())
    new_account(client)
    line = {**Q, "mode": "explain", "anchor_ref": "Berakhot 2a:4"}
    for path, body in (("ask", Q), ("ask", line), ("cards/suggest", {"unit": "Berakhot 2a:1"})):
        with pytest.raises(ValueError, match="could not be read"):
            client.post(f"/api/{path}", json=body, headers=H)
        assert usage_today(client) == 0, path
    # refused before the model is asked: not a passage, not the account's conversation, too many calls
    client = make(per_hour=0)
    new_account(client)
    assert client.post("/api/ask", json=Q, headers=H).status_code == 429
    assert usage_today(client) == 0
    client = make()
    new_account(client)
    assert client.post("/api/ask", json={**Q, "conversation_id": 999_999}, headers=H).status_code == 404
    assert client.post("/api/cards/suggest", json={"unit": "Nowhere 1"}, headers=H).status_code >= 400
    assert usage_today(client) == 0


def test_questions_sent_together_do_not_pass_the_quota(make: Callable[..., TestClient]) -> None:
    """Checked before the call and counted after it, all of them would pass on the same last question."""
    llm = SlowLLM()
    client = make(llm, free_calls_per_day=2, free_calls_per_month=20)
    new_account(client)
    with ThreadPoolExecutor() as pool:
        sent = [pool.submit(same_account(client).post, "/api/ask", json=Q, headers=H) for _ in range(5)]
        try:
            for _ in range(2):
                assert llm.started.acquire(timeout=20)
            deadline = time.monotonic() + 20
            while sum(r.done() for r in sent) < 3 and time.monotonic() < deadline:
                time.sleep(0.02)
            # counted from the moment it is asked, so the account sees that none are left
            assert client.get("/api/me").json()["usage"]["left"] == 0
        finally:
            llm.release.set()
    assert sorted(r.result().status_code for r in sent) == [200, 200, 402, 402, 402]
    assert len(llm.answer_requests) == 2 and usage_today(client) == 2


def test_the_last_question_is_reserved_by_one_call_at_a_time(
    make: Callable[..., TestClient], loaded: sessionmaker[Session]
) -> None:
    """The second call checks only after the first has counted: both hold the account's row to do it."""
    account = new_account(make())

    def second() -> None:
        with loaded() as other:
            user = other.get(User, account["id"])
            assert user is not None
            reserve_call(other, user, WEEKDAY.date(), 1, 20)

    with loaded() as s, ThreadPoolExecutor() as pool:
        s.scalars(select(User).where(User.id == account["id"]).with_for_update(key_share=True)).one()
        s.add(AiUsage(user_id=account["id"], day=WEEKDAY.date(), calls=1))
        s.flush()
        running = pool.submit(second)
        until_one_waits_for_a_lock(loaded)
        s.commit()
        with pytest.raises(QuotaExceededError):
            running.result(timeout=20)
    with loaded() as s:
        assert s.scalar(select(AiUsage.calls).where(AiUsage.user_id == account["id"])) == 1


def test_a_question_reserved_when_the_server_died_is_lost_for_that_day_only(
    make: Callable[..., TestClient], loaded: sessionmaker[Session]
) -> None:
    """Between the reservation and the answer nothing is held but the count of that day."""
    client = make(free_calls_per_day=1, free_calls_per_month=20)
    account = new_account(client)
    with loaded() as s:
        user = s.get(User, account["id"])
        assert user is not None
        reserve_call(s, user, WEEKDAY.date(), 1, 20)  # and the process ends here
    assert client.post("/api/ask", json=Q, headers=H).status_code == 402
    tomorrow = make(free_calls_per_day=1, free_calls_per_month=20, now=WEEKDAY + timedelta(hours=14))
    tomorrow.cookies.update(client.cookies)
    assert tomorrow.post("/api/ask", json=Q, headers=H).status_code == 200
    # given back on the day it was taken, even when midnight passed, and never below none
    with loaded() as s:
        for _ in range(2):
            release_call(s, account["id"], WEEKDAY.date())
    assert usage_today(client) == 0
    assert tomorrow.get("/api/me").json()["usage"] == {
        "today": 1, "month": 1, "per_day": 1, "per_month": 20, "left": 0,
    }  # fmt: skip


def test_a_line_asked_for_again_is_charged_once(make: Callable[..., TestClient]) -> None:
    client = make(free_calls_per_day=1, free_calls_per_month=20)
    new_account(client)
    line = {**Q, "mode": "explain", "anchor_ref": "Berakhot 2a:1"}
    first = client.post("/api/ask", json=line, headers=H).json()
    # the connection dropped before the answer came: "try again" finds it, with no question left
    again = client.post("/api/ask", json=line, headers=H)
    assert again.status_code == 200 and again.json() == first
    assert usage_today(client) == 1


def test_a_question_sent_again_with_its_id_is_charged_once(make: Callable[..., TestClient]) -> None:
    client = make(free_calls_per_day=1, free_calls_per_month=20)
    new_account(client)
    question = {**Q, "request_id": uuid.uuid4().hex}
    first = client.post("/api/ask", json=question, headers=H).json()
    again = client.post("/api/ask", json=question, headers=H)
    assert again.status_code == 200 and again.json() == first
    assert usage_today(client) == 1
    other = client.post("/api/ask", json={**question, "request_id": uuid.uuid4().hex}, headers=H)
    assert (other.status_code, other.json()["reason"]) == (402, "quota")


def test_card_suggestions_count_against_the_quota(make: Callable[..., TestClient]) -> None:
    client = make(free_calls_per_day=0)
    new_account(client)
    assert client.post("/api/cards/suggest", json={"unit": "Berakhot 2a"}, headers=H).status_code == 402


@pytest.mark.usefixtures("no_anatomies")
def test_a_new_anatomy_needs_a_subscription_but_reading_one_is_free(make: Callable[..., TestClient]) -> None:
    llm = AnatomyLLM()
    free = make(llm)
    new_account(free)
    r = free.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H)
    assert r.status_code == 402 and "subscription" in r.json()["detail"]
    assert llm.calls == 0

    admin = make(llm)
    sign_in(admin, "admin", ADMIN_PW)  # the admin is never limited
    assert admin.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H).status_code == 200

    # once written, it is everyone's: read, and asked for again, with no model call and no quota
    assert free.get("/api/anatomy", params={"ref": "Shabbat 2a"}).status_code == 200
    assert free.post("/api/anatomy", json={"ref": "Shabbat 2a"}, headers=H).status_code == 200
    assert llm.calls == 1
    assert free.get("/api/me").json()["usage"]["today"] == 0


# ---- sign-up ------------------------------------------------------------------------------------------


def test_sign_up_is_off_unless_configured(make: Callable[..., TestClient]) -> None:
    client = make(signup=False)
    r = client.post("/api/signup", json={"username": "someone", "password": "a-good-password"}, headers=H)
    assert r.status_code == 404
    assert client.get("/api/status").json()["signup"] is False


def test_sign_up_opens_a_free_account_and_signs_it_in(make: Callable[..., TestClient]) -> None:
    client = make()
    account = new_account(client)
    assert client.get("/api/me").json()["username"] == account["username"]
    other = make()
    taken = other.post(
        "/api/signup", json={"username": account["username"], "password": "another-password"}, headers=H
    )
    assert taken.status_code == 422
    for bad in (
        {"username": "admin", "password": "a-good-password"},
        {"username": "ab", "password": "x" * 12},
    ):
        assert other.post("/api/signup", json=bad, headers=H).status_code == 422
    short = other.post("/api/signup", json={"username": "shortpw", "password": "short"}, headers=H)
    assert short.status_code == 422


def test_sign_up_is_throttled_per_address(make: Callable[..., TestClient]) -> None:
    client = make()
    codes = [
        client.post(
            "/api/signup",
            json={"username": f"t{uuid.uuid4().hex[:10]}", "password": "a-good-password"},
            headers=H,
        ).status_code
        for _ in range(6)
    ]
    assert codes[:5] == [200] * 5 and codes[5] == 429


# ---- Paddle --------------------------------------------------------------------------------------------


def test_a_paid_subscription_lifts_the_quota_and_a_cancelled_one_restores_it(
    make: Callable[..., TestClient],
) -> None:
    client = make(free_calls_per_day=0)
    account = new_account(client)
    assert client.post("/api/ask", json=Q, headers=H).status_code == 402

    raw, headers = signed(subscription_event(account["id"]))
    r = client.post("/api/billing/paddle", content=raw, headers=headers)  # no CSRF header: Paddle sends none
    assert r.status_code == 200, r.text
    me = client.get("/api/me").json()
    assert me["plan"] == "pro" and me["subscriber"] is True and me["usage"] is None and me["can_manage"]
    assert client.post("/api/ask", json=Q, headers=H).status_code == 200

    # an older event arriving late does not undo a newer one
    late, headers = signed(subscription_event(account["id"], "canceled", at="2027-04-19T08:00:00Z"))
    assert client.post("/api/billing/paddle", content=late, headers=headers).json()["status"] == "stale"
    assert client.get("/api/me").json()["plan"] == "pro"

    ended, headers = signed(
        subscription_event(account["id"], "canceled", at="2027-05-20T08:00:00Z", kind="subscription.canceled")
    )
    assert client.post("/api/billing/paddle", content=ended, headers=headers).status_code == 200
    assert client.get("/api/me").json()["plan"] == "free"
    assert client.post("/api/ask", json=Q, headers=H).status_code == 402


def test_a_lapsed_period_ends_the_plan_after_the_grace_days(make: Callable[..., TestClient]) -> None:
    from datetime import datetime
    from zoneinfo import ZoneInfo

    client = make()
    account = new_account(client)
    raw, headers = signed(subscription_event(account["id"]))
    client.post("/api/billing/paddle", content=raw, headers=headers)
    later = make(now=datetime(2027, 5, 24, 10, 0, tzinfo=ZoneInfo("Asia/Jerusalem")))
    later.cookies.update(client.cookies)
    assert later.get("/api/me").json()["subscriber"] is False


def test_the_webhook_refuses_a_bad_or_old_signature(make: Callable[..., TestClient]) -> None:
    client = make()
    account = new_account(client)
    for raw, headers in (
        signed(subscription_event(account["id"]), secret="wrong"),
        signed(subscription_event(account["id"]), ts=int(time.time()) - 3600),
        (json.dumps(subscription_event(account["id"])).encode(), {}),
    ):
        assert client.post("/api/billing/paddle", content=raw, headers=headers).status_code == 401
    assert client.get("/api/me").json()["plan"] == "free"
    # and with no secret configured, every request is refused
    unset = make(paddle_webhook_secret=None)
    raw, headers = signed(subscription_event(account["id"]))
    assert unset.post("/api/billing/paddle", content=raw, headers=headers).status_code == 401


def test_the_webhook_is_answered_on_shabbat_too(make: Callable[..., TestClient]) -> None:
    client = make(closing="closed")
    raw, headers = signed({"event_type": "transaction.completed", "data": {}})
    r = client.post("/api/billing/paddle", content=raw, headers=headers)
    assert r.status_code == 200 and r.json()["status"] == "ignored"


def test_verify_signature_accepts_any_key_during_a_rotation() -> None:
    raw = b'{"a":1}'
    ts = 1_800_000_000
    good = hmac.new(b"new", f"{ts}:".encode() + raw, hashlib.sha256).hexdigest()
    assert verify_signature(f"ts={ts};h1=deadbeef;h1={good}", raw, "new", now=ts + 10)
    assert not verify_signature(f"ts={ts};h1={good}", raw + b" ", "new", now=ts + 10)
    assert not verify_signature(f"ts={ts};h1={good}", raw, "new", now=ts + 301)
    assert not verify_signature("h1=abc", raw, "new")


def test_checkout_asks_paddle_for_a_link_tied_to_the_account(make: Callable[..., TestClient]) -> None:
    sent: list[httpx2.Request] = []

    def paddle_api(request: httpx2.Request) -> httpx2.Response:
        sent.append(request)
        if request.url.path == "/transactions":
            return httpx2.Response(
                201,
                json={
                    "data": {"id": "txn_1", "checkout": {"url": "https://chavruta.example/pay?_ptxn=txn_1"}}
                },
            )
        return httpx2.Response(
            201, json={"data": {"urls": {"general": {"overview": "https://customer-portal.paddle.com/x"}}}}
        )

    paddle = Paddle(
        "pdl_key", "pri_monthly", client=httpx2.Client(transport=httpx2.MockTransport(paddle_api))
    )
    assert make().post("/api/billing/checkout", headers=H).status_code == 401  # signed out
    client = make(paddle=paddle)
    account = new_account(client)
    r = client.post("/api/billing/checkout", headers=H)
    assert r.status_code == 200 and r.json()["url"].endswith("_ptxn=txn_1")
    body = json.loads(sent[0].content)
    assert sent[0].url.host == "sandbox-api.paddle.com"
    assert sent[0].headers["Authorization"] == "Bearer pdl_key"
    assert body["items"] == [{"price_id": "pri_monthly", "quantity": 1}]
    assert body["custom_data"] == {"user_id": str(account["id"])}
    # no subscription yet, so nothing to manage
    assert client.post("/api/billing/portal", headers=H).status_code == 502

    raw, headers = signed(subscription_event(account["id"]))
    client.post("/api/billing/paddle", content=raw, headers=headers)
    assert client.post("/api/billing/checkout", headers=H).status_code == 409
    portal = client.post("/api/billing/portal", headers=H)
    assert portal.json()["url"].startswith("https://customer-portal.paddle.com/")
    assert sent[-1].url.path == f"/customers/ctm_{account['id']}/portal-sessions"


def test_without_paddle_configured_checkout_says_so(make: Callable[..., TestClient]) -> None:
    client = make()
    new_account(client)
    r = client.post("/api/billing/checkout", headers=H)
    assert r.status_code == 503 and "not set up" in r.json()["detail"]


def test_the_checkout_page_gets_the_client_token_without_signing_in(make: Callable[..., TestClient]) -> None:
    assert make().get("/api/billing/client").status_code == 503
    r = make(paddle_client_token="test_abc").get("/api/billing/client")
    assert r.json() == {"token": "test_abc", "sandbox": True}


def test_the_admin_can_give_an_account_a_plan(make: Callable[..., TestClient]) -> None:
    client = make(free_calls_per_day=0)
    account = new_account(client)
    path = f"/api/accounts/{account['username']}/plan"
    assert client.post(path, json={"plan": "pro"}, headers=H).status_code == 403
    admin = make()
    sign_in(admin, "admin", ADMIN_PW)
    assert admin.post(path, json={"plan": "pro"}, headers=H).json()["plan"] == "pro"
    assert client.post("/api/ask", json=Q, headers=H).status_code == 200
    assert admin.post("/api/accounts/nobody-here/plan", json={"plan": "pro"}, headers=H).status_code == 404
