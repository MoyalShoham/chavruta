"""Changing a password, and the one-time link for one that was forgotten."""

from __future__ import annotations

import logging
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session, sessionmaker

from chavruta import passwords, reset_link, services
from chavruta.db import PasswordReset, User, now
from tests.test_api import (
    ADMIN_PW,
    LEARNER_PW,
    H,
    answer_llm,
    build,
    same_account,
    sign_in,
    until_one_waits_for_a_lock,
)

pytestmark = pytest.mark.db

OLD = "the-first-password"
NEW = "another-password"


@pytest.fixture
def make(loaded: sessionmaker[Session]) -> Callable[..., TestClient]:
    def _make(**kw: Any) -> TestClient:
        return build(loaded, answer_llm(), signup=True, **kw)

    return _make


@pytest.fixture
def admin(make: Callable[..., TestClient]) -> TestClient:
    client = make()
    sign_in(client, "admin", ADMIN_PW)
    return client


def new_account(client: TestClient) -> str:
    name = f"w{uuid.uuid4().hex[:12]}"
    r = client.post("/api/signup", json={"username": name, "password": OLD}, headers=H)
    assert r.status_code == 200, r.text
    return name


def enter(client: TestClient, name: str, password: str) -> int:
    return client.post("/api/session", json={"username": name, "password": password}, headers=H).status_code


def change(client: TestClient, current: str, new: str) -> Any:
    return client.post("/api/password", json={"current": current, "new_password": new}, headers=H)


def link_for(admin: TestClient, name: str) -> str:
    r = admin.post(f"/api/accounts/{name}/reset-link", headers=H)
    assert r.status_code == 200, r.text
    path, _, token = r.json()["path"].partition("#")
    assert path == "/reset" and len(token) > 40
    return str(token)


def use(client: TestClient, token: str, new: str = NEW) -> Any:
    return client.post("/api/password/reset", json={"token": token, "new_password": new}, headers=H)


# ---- changing it -----------------------------------------------------------------------------------


def test_changing_a_password_ends_the_other_sessions_and_keeps_this_one(
    make: Callable[..., TestClient],
) -> None:
    here, phone = make(), make()
    name = new_account(here)
    assert enter(phone, name, OLD) == 200
    bystander = make()
    new_account(bystander)
    assert change(here, OLD, NEW).status_code == 204
    assert here.get("/api/me").json()["username"] == name
    assert phone.get("/api/me").status_code == 401
    assert bystander.get("/api/me").status_code == 200  # someone else's session is their own
    assert enter(phone, name, OLD) == 401
    assert enter(phone, name, NEW) == 200


def test_changing_it_needs_the_current_password_and_a_session(make: Callable[..., TestClient]) -> None:
    client = make()
    assert change(client, OLD, NEW).status_code == 401
    name = new_account(client)
    r = change(client, "not-the-password", NEW)
    assert (r.status_code, r.json()["reason"]) == (403, "wrong_password")
    r = change(client, OLD, "short")
    assert (r.status_code, r.json()["reason"]) == (422, "password_rules")
    assert enter(make(), name, OLD) == 200
    # without the header a form on another site could not send this either
    body = {"current": OLD, "new_password": NEW}
    assert client.post("/api/password", json=body).status_code == 403


def test_guessing_the_current_password_is_throttled(make: Callable[..., TestClient]) -> None:
    client = make()
    new_account(client)
    for _ in range(5):
        assert change(client, "guess", NEW).status_code == 403
    r = change(client, OLD, NEW)
    assert (r.status_code, r.json()["reason"]) == (429, "too_many_attempts")


def test_an_error_never_repeats_what_was_typed(make: Callable[..., TestClient]) -> None:
    client = make()
    new_account(client)
    assert "tiny-pw" not in change(client, OLD, "tiny-pw").text
    long = "t" * 201
    assert long not in use(client, long).text


# ---- a one-time link -------------------------------------------------------------------------------


def test_a_link_sets_a_new_password_once_and_ends_every_session(
    make: Callable[..., TestClient], admin: TestClient
) -> None:
    old = make()
    name = new_account(old)
    token = link_for(admin, name)
    assert old.get("/api/me").status_code == 200  # issuing a link changes nothing by itself
    person = make()
    r = use(person, token)
    assert r.status_code == 200 and r.json()["username"] == name
    assert person.get("/api/me").json()["username"] == name  # signed in with it
    assert old.get("/api/me").status_code == 401
    assert enter(make(), name, OLD) == 401 and enter(make(), name, NEW) == 200
    again = use(make(), token, "a-third-password")
    assert (again.status_code, again.json()["reason"]) == (410, "reset_link")
    assert enter(make(), name, "a-third-password") == 401


def test_a_link_works_for_a_day_and_only_the_newest_one(
    make: Callable[..., TestClient], admin: TestClient, loaded: sessionmaker[Session]
) -> None:
    name = new_account(make())
    first, second = link_for(admin, name), link_for(admin, name)
    assert use(make(), first).status_code == 410
    with loaded() as s:
        row = s.get(PasswordReset, services.token_hash(second))
        assert row is not None
        assert timedelta(hours=23, minutes=59) < row.expires_at - now() <= timedelta(hours=24)
        s.execute(update(PasswordReset).values(expires_at=now() - timedelta(seconds=1)))
        s.commit()
    assert use(make(), second).status_code == 410
    assert enter(make(), name, OLD) == 200  # nothing changed


def test_changing_the_password_cancels_a_link_that_is_open(
    make: Callable[..., TestClient], admin: TestClient
) -> None:
    client = make()
    token = link_for(admin, new_account(client))
    assert change(client, OLD, NEW).status_code == 204
    assert use(make(), token, "a-third-password").status_code == 410


def test_a_weak_new_password_does_not_spend_the_link(
    make: Callable[..., TestClient], admin: TestClient
) -> None:
    token = link_for(admin, new_account(make()))
    client = make()
    assert use(client, token, "short").json()["reason"] == "password_rules"
    assert use(client, token).status_code == 200


def test_only_the_hash_is_stored_and_the_token_is_never_logged(
    make: Callable[..., TestClient],
    admin: TestClient,
    loaded: sessionmaker[Session],
    caplog: pytest.LogCaptureFixture,
) -> None:
    name = new_account(make())
    with caplog.at_level(logging.DEBUG):
        token = link_for(admin, name)
        use(make(), token)
        use(make(), token)
    assert token not in caplog.text and services.token_hash(token) not in caplog.text
    with loaded() as s:
        stored = str([(r.token_hash, r.user_id) for r in s.scalars(select(PasswordReset))])
    assert token not in stored and services.token_hash(token) in stored


def test_guessing_links_is_throttled(make: Callable[..., TestClient]) -> None:
    client = make()
    for _ in range(5):
        assert use(client, "guess").status_code == 410
    assert use(client, "guess").status_code == 429


def test_the_accounts_and_the_links_are_for_the_admin(
    make: Callable[..., TestClient], admin: TestClient
) -> None:
    client = make()
    name = new_account(client)
    for r in (client.get("/api/accounts"), client.post("/api/accounts/admin/reset-link", headers=H)):
        assert (r.status_code, r.json()["reason"]) == (403, "admin_only")
    row = next(a for a in admin.get("/api/accounts").json() if a["username"] == name)
    assert set(row) == {"username", "display_name", "role", "created_at"}
    missing = admin.post("/api/accounts/no-one-here/reset-link", headers=H)
    assert missing.status_code == 404


def test_an_admin_s_session_cannot_make_a_link_to_the_admin_s_own_account(
    admin: TestClient, loaded: sessionmaker[Session]
) -> None:
    """It would turn a session left open somewhere into the account, with no need for its password."""
    for name in ("admin", " Admin "):
        r = admin.post(f"/api/accounts/{name}/reset-link", headers=H)
        assert (r.status_code, r.json()["reason"]) == (409, "own_reset_link"), name
        assert "path" not in r.json()
    with loaded() as s:
        assert open_links(s, "admin") == 0


def open_links(s: Session, name: str) -> int:
    user = services.account(s, name)
    q = select(PasswordReset).where(PasswordReset.user_id == user.id, PasswordReset.used_at.is_(None))
    return len(s.scalars(q).all())


def test_a_password_changed_with_a_link_meanwhile_is_not_overwritten(
    make: Callable[..., TestClient], admin: TestClient, loaded: sessionmaker[Session]
) -> None:
    """Someone who holds a stolen session, and knows the old password, sends a change that was read
    before the owner's link was used, and is carried out after it."""
    name = new_account(make())
    token = link_for(admin, name)
    with loaded() as late:
        user = services.account(late, name)  # the old password, as this request read it
        assert use(make(), token).status_code == 200
        with pytest.raises(passwords.WrongPasswordError):
            passwords.change(late, user, OLD, "the-thief-s-password", None)
    assert enter(make(), name, NEW) == 200
    assert enter(make(), name, "the-thief-s-password") == 401


def test_a_change_waits_for_a_link_that_is_being_used(
    make: Callable[..., TestClient], loaded: sessionmaker[Session]
) -> None:
    client = make()
    name = new_account(client)
    with ThreadPoolExecutor() as pool:
        with loaded() as s:
            user = s.scalars(select(User).where(User.username == name).with_for_update()).one()
            late = pool.submit(change, client, OLD, "a-third-password")
            until_one_waits_for_a_lock(loaded)
            passwords._set(s, user, NEW)
        r = late.result()
    assert (r.status_code, r.json()["reason"]) == (403, "wrong_password")
    assert enter(make(), name, NEW) == 200


def test_a_link_and_a_change_at_the_same_moment_do_not_block_each_other(
    make: Callable[..., TestClient], admin: TestClient, loaded: sessionmaker[Session]
) -> None:
    """Both lock the account before the link. The other way round, each would hold what the other one
    waits for, and the database would end one of them with an error."""
    name = new_account(make())
    token = link_for(admin, name)
    with ThreadPoolExecutor() as pool:
        with loaded() as s:
            user = s.scalars(select(User).where(User.username == name).with_for_update()).one()
            using = pool.submit(use, make(), token)
            until_one_waits_for_a_lock(loaded)
            passwords._set(s, user, "a-third-password")
        r = using.result()
    assert (r.status_code, r.json()["reason"]) == (410, "reset_link")
    assert enter(make(), name, "a-third-password") == 200


def test_of_links_issued_at_the_same_moment_one_stays_open(
    make: Callable[..., TestClient], admin: TestClient, loaded: sessionmaker[Session]
) -> None:
    name = new_account(make())
    others = [same_account(admin) for _ in range(4)]
    with ThreadPoolExecutor() as pool:
        with loaded() as s:
            s.scalars(select(User).where(User.username == name).with_for_update()).one()
            issued = [pool.submit(link_for, client, name) for client in others]
            until_one_waits_for_a_lock(loaded, len(others))
        tokens = [i.result() for i in issued]
    with loaded() as s:
        assert open_links(s, name) == 1
    assert sorted(use(make(), t).status_code for t in tokens) == [200, 410, 410, 410]


# ---- signing in and the configured passwords -------------------------------------------------------


def test_a_capital_letter_the_phone_added_does_not_lock_anyone_out(
    make: Callable[..., TestClient],
) -> None:
    name = new_account(make())
    assert enter(make(), f" {name.capitalize()} ", OLD) == 200


def test_a_changed_password_survives_a_restart_until_the_configured_one_changes(
    loaded: sessionmaker[Session],
) -> None:
    def hash_of() -> str:
        return s.scalars(select(User.password_hash).where(User.username == "learner")).one()

    with loaded() as s:
        services.ensure_users(s, LEARNER_PW, ADMIN_PW)
        user = services.account(s, "learner")
        token = services.open_session(s, user, 1)
        try:
            passwords.change(s, user, LEARNER_PW, NEW, token)
            services.ensure_users(s, LEARNER_PW, ADMIN_PW)  # a restart
            assert services.matches(hash_of(), NEW)
            assert services.user_for(s, token) is not None
            link, _ = passwords.issue_link(s, user)
            services.ensure_users(s, LEARNER_PW, ADMIN_PW)
            assert open_links(s, "learner") == 1  # a restart cancels nothing
            services.ensure_users(s, "put-in-the-file-now", ADMIN_PW)
            assert services.matches(hash_of(), "put-in-the-file-now")
            assert services.user_for(s, token) is None  # a new password ends the sessions
            with pytest.raises(passwords.ResetLinkError):  # and the links that are open
                passwords.use_link(s, link, "whoever-held-the-link")
            passwords.issue_link(s, user)
            passwords.change(s, user, "put-in-the-file-now", "chosen-in-the-app", None)
            passwords.issue_link(s, user)
            services.ensure_users(s, "chosen-in-the-app", ADMIN_PW)  # it has this password already
            assert open_links(s, "learner") == 0
        finally:
            services.ensure_users(s, LEARNER_PW, ADMIN_PW)
        assert services.matches(hash_of(), LEARNER_PW)


def test_a_database_from_before_this_keeps_working(loaded: sessionmaker[Session]) -> None:
    with loaded() as s:
        services.ensure_users(s, LEARNER_PW, ADMIN_PW)
        s.execute(update(User).values(configured_hash=None))
        s.commit()
        token = services.open_session(s, services.account(s, "admin"), 1)
        services.ensure_users(s, LEARNER_PW, ADMIN_PW)
        assert services.user_for(s, token) is not None
        admin = services.account(s, "admin")
        assert admin.configured_hash and services.matches(admin.password_hash, ADMIN_PW)


# ---- the operator's command ------------------------------------------------------------------------


def test_the_command_line_prints_a_link_that_works(
    make: Callable[..., TestClient],
    loaded: sessionmaker[Session],
    pg_url: str,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    monkeypatch.setenv("CHAVRUTA_DATABASE_URL", pg_url)
    monkeypatch.setenv("CHAVRUTA_HOST", "chavruta.example.org")
    monkeypatch.setattr(reset_link, "load_env_file", lambda: False)
    name = new_account(make())
    assert reset_link.main([name]) == 0
    url = capsys.readouterr().out.strip()
    assert url.startswith("https://chavruta.example.org/reset#")
    assert use(make(), url.partition("#")[2]).json()["username"] == name
    assert reset_link.main(["no-one-here"]) == 1
    assert capsys.readouterr().out == ""
    assert reset_link.main(["admin"]) == 0  # for the admin too: this is how they get back in
    assert "/reset#" in capsys.readouterr().out
    with loaded() as s:
        services.cancel_reset_links(s, services.account(s, "admin"))
        s.commit()
    assert reset_link.main([name, "--url", "http://localhost:3200/"]) == 0
    assert capsys.readouterr().out.startswith("http://localhost:3200/reset#")
