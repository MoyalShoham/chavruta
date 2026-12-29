"""Accounts deleted after a year without a sign-in or by their owner, conversations deleted by theirs,
and the policy that promises it."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import ColumnElement, func, select, update
from sqlalchemy.orm import Session, sessionmaker

from chavruta import deletion, services
from chavruta.db import (
    AiUsage,
    AnatomyReport,
    AnatomyRow,
    Base,
    Card,
    Conversation,
    LoginSession,
    Message,
    Note,
    PasswordReset,
    Plan,
    PlanProgress,
    Review,
    Role,
    User,
    now,
)
from tests.test_api import ADMIN_PW, H, answer_llm, build, sign_in, until_one_waits_for_a_lock

pytestmark = pytest.mark.db

PASSWORD = "a-long-password"
#: In the past, so that no account that another test just opened is a year old by it.
AT = datetime(2026, 6, 30, 12, tzinfo=UTC)
A_YEAR_BEFORE = datetime(2025, 6, 30, 12, tzinfo=UTC)
SECOND = timedelta(seconds=1)


@pytest.fixture
def make(loaded: sessionmaker[Session]) -> Callable[..., TestClient]:
    def _make(**kw: Any) -> TestClient:
        return build(loaded, answer_llm(), signup=True, **kw)

    return _make


def new_name() -> str:
    return f"d{uuid.uuid4().hex[:12]}"


def add_account(s: Session, last: datetime = AT, **more: Any) -> int:
    name = new_name()
    values: dict[str, Any] = {
        "username": name,
        "display_name": name,
        "role": Role.LEARNER,
        "password_hash": "x",
    }
    user = User(**values | {"last_sign_in_at": last} | more)
    s.add(user)
    s.commit()
    return user.id


def delete_at(sessions: sessionmaker[Session], at: datetime = AT) -> int:
    with sessions() as s:
        return deletion.delete_inactive(s, at)


def there(sessions: sessionmaker[Session], user_id: int) -> bool:
    with sessions() as s:
        return s.get(User, user_id) is not None


def sign_up(client: TestClient, **more: Any) -> str:
    name = new_name()
    body = {"username": name, "password": PASSWORD} | more
    r = client.post("/api/signup", json=body, headers=H)
    assert r.status_code == 200, r.text
    return name


def age(sessions: sessionmaker[Session], name: str, last: datetime = A_YEAR_BEFORE - SECOND) -> int:
    """As if this was the last time that the account was signed in to."""
    with sessions() as s:
        s.execute(update(User).where(User.username == name).values(last_sign_in_at=last))
        s.commit()
        return services.account(s, name).id


def last_sign_in(sessions: sessionmaker[Session], name: str) -> datetime:
    with sessions() as s:
        return services.account(s, name).last_sign_in_at


def fill(s: Session, user_id: int) -> int:
    """One of everything an account can hold, and a report, whose id it returns."""
    talk = Conversation(user_id=user_id, mode="ask", title="x")
    card = Card(user_id=user_id, ref="Berakhot 2a:1", front="a", back="b")
    plan = Plan(user_id=user_id, kind="daf_yomi", title="x", start_date=date(2026, 1, 1))
    anatomy = AnatomyRow(
        ref=f"Test {uuid.uuid4().hex[:12]}",
        prompt_version=1,
        model="m",
        data={},
        input_tokens=1,
        output_tokens=1,
        created_by=user_id,
    )
    s.add_all([talk, card, plan, anatomy])
    s.flush()
    report = AnatomyReport(anatomy_id=anatomy.id, user_id=user_id, step=0, body="a mistake")
    later = now() + timedelta(hours=1)
    s.add_all(
        [
            Message(conversation_id=talk.id, role="user", text="?", payload={}),
            Review(card_id=card.id, grade=4),
            PlanProgress(plan_id=plan.id, unit="Berakhot 2"),
            Note(user_id=user_id, ref="Berakhot 2a:1", body="x"),
            AiUsage(user_id=user_id, day=date(2026, 1, 1), calls=1),
            LoginSession(token_hash=uuid.uuid4().hex, user_id=user_id, expires_at=later),
            PasswordReset(token_hash=uuid.uuid4().hex, user_id=user_id, expires_at=later),
            report,
        ]
    )
    s.commit()
    return report.id


#: Whose row it is, for every table that holds something of an account, straight or through another.
THROUGH = {
    "messages": ("conversations", "conversation_id"),
    "reviews": ("cards", "card_id"),
    "plan_progress": ("plans", "plan_id"),
}


def held(s: Session, user_id: int) -> dict[str, int]:
    tables = Base.metadata.tables
    out = {}
    where: ColumnElement[bool]
    for name, table in tables.items():
        if name in THROUGH:
            parent, key = THROUGH[name]
            mine = select(tables[parent].c.id).where(tables[parent].c.user_id == user_id)
            where = table.c[key].in_(mine)
        elif "user_id" in table.c:
            where = table.c.user_id == user_id
        else:
            continue
        out[name] = s.scalar(select(func.count()).select_from(table).where(where)) or 0
    return out


def test_an_account_is_deleted_only_after_twelve_whole_months(loaded: sessionmaker[Session]) -> None:
    with loaded() as s:
        over = add_account(s, A_YEAR_BEFORE - SECOND)
        exactly = add_account(s, A_YEAR_BEFORE)
        under = add_account(s, A_YEAR_BEFORE + SECOND)
        # opened long ago, and still used
        old = add_account(s, AT - timedelta(days=1), created_at=A_YEAR_BEFORE - timedelta(days=900))
    assert delete_at(loaded) == 1
    assert [there(loaded, x) for x in (over, exactly, under, old)] == [False, True, True, True]
    assert delete_at(loaded) == 0  # and again changes nothing
    assert delete_at(loaded, AT + SECOND) == 1  # the one at the boundary, a second later
    assert [there(loaded, x) for x in (exactly, under, old)] == [False, True, True]


def test_the_months_are_of_the_calendar_also_in_a_leap_year(loaded: sessionmaker[Session]) -> None:
    with loaded() as s:
        account = add_account(s, datetime(2023, 3, 1, tzinfo=UTC))
    # 365 days later, but the year is not over
    assert delete_at(loaded, datetime(2024, 2, 29, 23, 59, tzinfo=UTC)) == 0
    assert there(loaded, account)
    assert delete_at(loaded, datetime(2024, 3, 1, 0, 1, tzinfo=UTC)) == 1


def test_everything_in_the_account_goes_and_nothing_of_another_one(loaded: sessionmaker[Session]) -> None:
    with loaded() as s:
        gone, stays = add_account(s, A_YEAR_BEFORE - SECOND), add_account(s)
        report = fill(s, gone)
        fill(s, stays)
        before = held(s, stays)
        assert held(s, gone) == before
        assert all(before.values()), before  # so a table added later has to be filled here too
    assert delete_at(loaded) == 1
    with loaded() as s:
        assert not any(held(s, gone).values()), held(s, gone)
        assert held(s, stays) == before
        # the report of a mistake stays for the admin, and no longer says whose it was
        row = s.get(AnatomyReport, report)
        assert row is not None and (row.user_id, row.body) == (None, "a mistake")
        written = s.get(AnatomyRow, row.anatomy_id)
        assert written is not None and written.created_by is None


def test_accounts_that_are_never_deleted_for_not_being_used(loaded: sessionmaker[Session]) -> None:
    long_ago = A_YEAR_BEFORE - timedelta(days=400)
    build(loaded, answer_llm())  # opens the built-in accounts
    for name in services.BUILT_IN:
        age(loaded, name, long_ago)
    with loaded() as s:
        kept = [
            add_account(s, long_ago, role=Role.ADMIN),
            add_account(s, long_ago, plan="pro"),
            add_account(s, long_ago, plan="pro", plan_until=AT + timedelta(days=5)),
        ]
        ended = add_account(s, long_ago, plan="pro", plan_until=AT - timedelta(days=30))
    try:
        assert delete_at(loaded) == 1
        assert all(there(loaded, x) for x in kept) and not there(loaded, ended)
        with loaded() as s:
            assert all(services.account(s, name) for name in services.BUILT_IN)
    finally:
        for name in services.BUILT_IN:
            age(loaded, name, now())


def test_every_way_in_counts_as_a_sign_in_and_nothing_else_does(
    loaded: sessionmaker[Session], make: Callable[..., TestClient]
) -> None:
    client = make()
    started = now()
    name = sign_up(client)
    assert last_sign_in(loaded, name) >= started
    old = A_YEAR_BEFORE - SECOND

    age(loaded, name)
    r = client.post("/api/session", json={"username": name, "password": "not-the-password"}, headers=H)
    assert r.status_code == 401
    assert client.get("/api/me").status_code == 200  # the session that is open goes on
    assert last_sign_in(loaded, name) == old

    sign_in(client, name, PASSWORD)
    assert last_sign_in(loaded, name) >= started

    age(loaded, name)
    admin = make()
    sign_in(admin, "admin", ADMIN_PW)
    path = admin.post(f"/api/accounts/{name}/reset-link", headers=H).json()["path"]
    assert last_sign_in(loaded, name) == old  # issued, and not used yet
    body = {"token": path.partition("#")[2], "new_password": "another-password"}
    assert client.post("/api/password/reset", json=body, headers=H).status_code == 200
    assert last_sign_in(loaded, name) >= started
    delete_at(loaded)
    assert client.get("/api/me").status_code == 200


def test_whoever_signs_in_at_the_last_moment_keeps_the_account(loaded: sessionmaker[Session]) -> None:
    with loaded() as s:
        account = add_account(s, A_YEAR_BEFORE - SECOND)
    with loaded() as s, ThreadPoolExecutor(1) as pool:
        user = s.get(User, account)
        assert user is not None
        s.refresh(user, with_for_update=True)  # as services.login does
        deleting = pool.submit(delete_at, loaded)
        until_one_waits_for_a_lock(loaded)
        services.open_session(s, user, 12)
        assert deleting.result(timeout=30) == 0
    assert there(loaded, account)


def test_whoever_signs_in_a_moment_too_late_is_told_so_and_not_failed(
    loaded: sessionmaker[Session], make: Callable[..., TestClient]
) -> None:
    client = make()
    name = sign_up(client)
    account = age(loaded, name)
    body = {"username": name, "password": PASSWORD}
    with loaded() as s, ThreadPoolExecutor(1) as pool:
        s.delete(s.get(User, account))
        s.flush()  # deleted, and not committed yet
        entering = pool.submit(lambda: client.post("/api/session", json=body, headers=H))
        until_one_waits_for_a_lock(loaded)
        s.commit()
        assert entering.result(timeout=30).status_code == 401


def test_a_round_that_fails_does_not_stop_the_app(caplog: pytest.LogCaptureFixture) -> None:
    def broken() -> Session:
        raise RuntimeError("the database is away")

    deletion.run(broken, AT)  # type: ignore[arg-type]
    assert "could not be deleted" in caplog.text


def test_a_round_says_how_many_and_forgets_old_sign_ins(
    loaded: sessionmaker[Session], caplog: pytest.LogCaptureFixture
) -> None:
    with loaded() as s:
        add_account(s, A_YEAR_BEFORE - SECOND)
        account = add_account(s)
        for ended in (timedelta(days=30, seconds=1), timedelta(days=30), timedelta(0)):
            s.add(LoginSession(token_hash=uuid.uuid4().hex, user_id=account, expires_at=AT - ended))
        s.commit()
    deletion.run(loaded, AT)
    assert "accounts deleted after 12 months without a sign-in: 1" in caplog.text
    with loaded() as s:
        assert held(s, account)["login_sessions"] == 2


# ---- by the owner ----------------------------------------------------------------------------------


def delete_me(client: TestClient, password: str = PASSWORD) -> Any:
    return client.post("/api/account/delete", json={"password": password}, headers=H)


def test_an_account_is_deleted_by_its_owner_with_the_password(
    loaded: sessionmaker[Session], make: Callable[..., TestClient]
) -> None:
    client = make()
    name = sign_up(client)
    with loaded() as s:
        account = services.account(s, name).id
        fill(s, account)
    r = delete_me(client, "not-the-password")
    assert (r.status_code, r.json()["reason"]) == (403, "wrong_password")
    assert client.get("/api/me").status_code == 200 and there(loaded, account)

    assert delete_me(client).status_code == 204
    assert client.get("/api/me").status_code == 401
    with loaded() as s:
        assert not any(held(s, account).values())
    body = {"username": name, "password": PASSWORD}
    assert client.post("/api/session", json=body, headers=H).status_code == 401
    # the name is free again, and what opens under it is empty
    assert client.post("/api/signup", json=body, headers=H).status_code == 200
    assert client.get("/api/conversations").json() == []


def test_guessing_the_password_to_delete_an_account_is_throttled(make: Callable[..., TestClient]) -> None:
    client = make()
    sign_up(client)
    codes = [delete_me(client, "not-the-password").status_code for _ in range(6)]
    assert codes[0] == 403 and codes[-1] == 429
    assert delete_me(client).status_code == 429


def test_accounts_that_cannot_be_deleted_from_inside(
    loaded: sessionmaker[Session], make: Callable[..., TestClient]
) -> None:
    admin = make()
    sign_in(admin, "admin", ADMIN_PW)
    r = delete_me(admin, ADMIN_PW)
    assert (r.status_code, r.json()["reason"]) == (409, "account_kept")

    client = make(billing=True)
    name = sign_up(client)
    with loaded() as s:
        user = services.account(s, name)
        user.plan, user.billing_subscription_id = "pro", f"sub_{name}"
        s.commit()
    r = delete_me(client)  # deleted, it would go on being charged
    assert (r.status_code, r.json()["reason"]) == (409, "subscription_open")
    with loaded() as s:
        services.account(s, name).plan = "free"
        s.commit()
    assert delete_me(client).status_code == 204


def test_a_conversation_is_deleted_by_whoever_it_belongs_to(
    loaded: sessionmaker[Session], make: Callable[..., TestClient]
) -> None:
    client, other = make(), make()
    sign_up(client)
    sign_up(other)
    ids = [
        client.post("/api/ask", json={"question": "שמע ישראל"}, headers=H).json()["conversation_id"]
        for _ in range(2)
    ]
    assert other.delete(f"/api/conversations/{ids[0]}", headers=H).status_code == 404
    assert client.delete(f"/api/conversations/{ids[0]}", headers=H).status_code == 204
    assert client.delete(f"/api/conversations/{ids[0]}", headers=H).status_code == 404
    assert [c["id"] for c in client.get("/api/conversations").json()] == [ids[1]]
    with loaded() as s:
        left = select(func.count()).select_from(Message)
        assert s.scalar(left.where(Message.conversation_id == ids[0])) == 0
        assert s.scalar(left.where(Message.conversation_id == ids[1])) == 2


# ---- the policy ------------------------------------------------------------------------------------


def test_without_the_policy_nothing_is_said_of_it(make: Callable[..., TestClient]) -> None:
    client = make()
    assert client.get("/api/status").json()["legal"] is False
    assert client.get("/api/legal").status_code == 404
    sign_up(client)  # and an account opens as before


def test_what_the_policy_leaves_open_is_filled_in_on_the_server(make: Callable[..., TestClient]) -> None:
    empty = make(legal=True)
    assert empty.get("/api/status").json()["legal"] is True
    assert set(empty.get("/api/legal").json().values()) == {None}
    client = make(
        legal=True,
        legal_updated="2027-01-10",
        legal_business_number="עוסק 000",
        legal_postal_address="a street",
        legal_hosting="a host",
        closing="closed",  # it is read on Shabbat too, when nothing else is
    )
    assert client.get("/api/works").status_code == 423
    assert client.get("/api/legal").json() == {
        "updated": "2027-01-10",
        "business_number": "עוסק 000",
        "postal_address": "a street",
        "hosting": "a host",
    }


def test_with_the_policy_an_account_opens_only_with_consent(
    loaded: sessionmaker[Session], make: Callable[..., TestClient]
) -> None:
    client = make(legal=True)
    name = new_name()
    body: dict[str, Any] = {"username": name, "password": PASSWORD}
    for refused in (body, body | {"consent": False}):
        r = client.post("/api/signup", json=refused, headers=H)
        assert (r.status_code, r.json()["reason"]) == (422, "consent")
    with loaded() as s:
        assert s.scalar(select(func.count()).select_from(User).where(User.username == name)) == 0
    assert client.post("/api/signup", json=body | {"consent": True}, headers=H).status_code == 200
