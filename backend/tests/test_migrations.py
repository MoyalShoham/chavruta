"""The migrations, up and down, on a database of their own."""

from __future__ import annotations

from collections.abc import Iterator
from datetime import timedelta

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError

from chavruta import deletion
from chavruta.db import make_sessions, now
from tests.conftest import BACKEND

pytestmark = pytest.mark.db


@pytest.fixture
def empty_db(pg_url: str) -> Iterator[str]:
    """A new, empty database in the tests' PostgreSQL."""
    server = create_engine(pg_url, isolation_level="AUTOCOMMIT")
    with server.connect() as c:
        c.execute(text("CREATE DATABASE migrations"))
    yield pg_url.rsplit("/", 1)[0] + "/migrations"
    with server.connect() as c:
        c.execute(text("DROP DATABASE migrations WITH (FORCE)"))
    server.dispose()


def config(url: str) -> Config:
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", url)
    return cfg


def test_the_migrations_are_one_line_and_match_the_models(empty_db: str) -> None:
    cfg = config(empty_db)
    script = ScriptDirectory.from_config(cfg)
    assert [r.revision for r in script.walk_revisions()] == [f"{n:04}" for n in range(10, 0, -1)]
    command.upgrade(cfg, "head")
    command.check(cfg)  # raises if the models have something the migrations do not


def test_an_anatomy_written_before_reviews_becomes_a_draft_and_survives_the_way_back(empty_db: str) -> None:
    cfg = config(empty_db)
    command.upgrade(cfg, "0004")
    engine = create_engine(empty_db)
    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO anatomies"
                " (ref, prompt_version, model, data, input_tokens, output_tokens, created_at)"
                " VALUES ('Shabbat 2a', 1, 'm', '{\"title\": \"x\"}', 1, 1, now())"
            )
        )
    command.upgrade(cfg, "0005")
    with engine.begin() as c:
        row = c.execute(text("SELECT status, reviewed_by, reviewed_at, corrections FROM anatomies")).one()
        assert tuple(row) == ("draft", None, None, [])
        c.execute(
            text(
                "INSERT INTO anatomy_reports (anatomy_id, step, body, resolved, created_at)"
                " SELECT id, 0, 'x', false, now() FROM anatomies"
            )
        )
    command.downgrade(cfg, "0004")
    with engine.begin() as c:
        assert c.execute(text("SELECT ref, data->>'title' FROM anatomies")).one() == ("Shabbat 2a", "x")
        assert "anatomy_reports" not in inspect(c).get_table_names()
        assert "status" not in {x["name"] for x in inspect(c).get_columns("anatomies")}
    command.upgrade(cfg, "head")
    with engine.begin() as c:
        assert c.execute(text("SELECT status FROM anatomies")).scalar_one() == "draft"
    engine.dispose()


def test_accounts_survive_reset_links_being_added_taken_back_and_added_again(empty_db: str) -> None:
    cfg = config(empty_db)
    command.upgrade(cfg, "0005")
    engine = create_engine(empty_db)

    def account() -> tuple[str, str]:
        with engine.begin() as c:
            return tuple(c.execute(text("SELECT username, password_hash FROM users")).one())

    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO users (username, display_name, role, password_hash, created_at, plan)"
                " VALUES ('rivka', 'Rivka', 'LEARNER', 'hash', now(), 'free')"
            )
        )
    command.upgrade(cfg, "0006")
    with engine.begin() as c:
        assert c.execute(text("SELECT configured_hash FROM users")).scalar_one() is None
        c.execute(
            text(
                "INSERT INTO password_resets (token_hash, user_id, created_at, expires_at)"
                " SELECT 'token', id, now(), now() FROM users"
            )
        )
    command.downgrade(cfg, "0005")
    with engine.begin() as c:
        assert "password_resets" not in inspect(c).get_table_names()
        assert "configured_hash" not in {x["name"] for x in inspect(c).get_columns("users")}
        assert "anatomy_reports" in inspect(c).get_table_names()  # 0005 is still there
    assert account() == ("rivka", "hash")
    command.upgrade(cfg, "head")
    command.check(cfg)
    assert account() == ("rivka", "hash")
    engine.dispose()


def test_cards_keep_their_text_and_progress_when_steps_are_added_and_taken_back(empty_db: str) -> None:
    cfg = config(empty_db)
    command.upgrade(cfg, "0006")
    engine = create_engine(empty_db)
    insert = (
        "INSERT INTO cards (user_id, ref, front, back, ease, interval, repetitions, lapses, origin,"
        " created_at{more}) SELECT id, 'Shabbat 2a:1', :front, 'back', 2.5, 6, 2, 0, 'manual', now(){value}"
        " FROM users"
    )

    def fronts() -> list[tuple[str, int]]:
        with engine.begin() as c:
            return [tuple(r) for r in c.execute(text("SELECT front, interval FROM cards ORDER BY id"))]

    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO users (username, display_name, role, password_hash, created_at, plan)"
                " VALUES ('rivka', 'Rivka', 'LEARNER', 'hash', now(), 'free')"
            )
        )
        for front in ("one", "two"):  # two cards of one line, as there have always been
            c.execute(text(insert.format(more="", value="")), {"front": front})
    command.upgrade(cfg, "0007")
    assert fronts() == [("one", 6), ("two", 6)]
    with engine.begin() as c:
        assert set(c.execute(text("SELECT step FROM cards")).scalars()) == {None}
        c.execute(text(insert.format(more=", step", value=", 3")), {"front": "step 3"})
    with pytest.raises(IntegrityError), engine.begin() as c:
        c.execute(text(insert.format(more=", step", value=", 3")), {"front": "again"})
    command.downgrade(cfg, "0006")
    assert fronts() == [("one", 6), ("two", 6), ("step 3", 6)]
    command.upgrade(cfg, "head")
    command.check(cfg)
    engine.dispose()


def test_notes_from_before_requests_had_names_are_kept_and_a_name_is_used_once(empty_db: str) -> None:
    cfg = config(empty_db)
    command.upgrade(cfg, "0007")
    engine = create_engine(empty_db)
    insert = (
        "INSERT INTO notes (user_id, ref, body, created_at, updated_at{more})"
        " SELECT id, 'Shabbat 2a:1', :body, now(), now(){value} FROM users"
    )

    def bodies() -> list[str]:
        with engine.begin() as c:
            return list(c.execute(text("SELECT body FROM notes ORDER BY id")).scalars())

    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO users (username, display_name, role, password_hash, created_at, plan)"
                " VALUES ('rivka', 'Rivka', 'LEARNER', 'hash', now(), 'free'),"
                " ('dina', 'Dina', 'LEARNER', 'hash', now(), 'free')"
            )
        )
        for body in ("one", "two"):
            c.execute(text(insert.format(more="", value="")), {"body": body})
    command.upgrade(cfg, "0008")
    assert bodies() == ["one", "one", "two", "two"]
    named = text(insert.format(more=", request_id", value=", 'a-request'"))
    with engine.begin() as c:
        c.execute(named, {"body": "named"})  # by each of the two: a name belongs to its account
    with pytest.raises(IntegrityError), engine.begin() as c:
        c.execute(named, {"body": "again"})
    command.downgrade(cfg, "0007")
    assert bodies() == ["one", "one", "two", "two", "named", "named"]
    command.upgrade(cfg, "head")
    command.check(cfg)
    engine.dispose()


def test_everything_survives_the_way_from_the_first_pilot_to_today_and_back_and_again(empty_db: str) -> None:
    """0004 is what a server that ran before the open door has. Whoever has to go back to that image goes
    back through all of the later migrations at once, with what was written since."""
    cfg = config(empty_db)
    command.upgrade(cfg, "0004")
    engine = create_engine(empty_db)

    def run(*statements: str) -> None:
        with engine.begin() as c:
            for x in statements:
                c.execute(text(x))

    def kept() -> list[tuple[object, ...]]:
        queries = (
            "SELECT username, password_hash, plan FROM users ORDER BY id",
            "SELECT ref, body FROM notes ORDER BY id",
            "SELECT ref, front, back, interval, origin FROM cards ORDER BY id",
            "SELECT ref, data->>'title' FROM anatomies ORDER BY id",
        )
        with engine.begin() as c:
            return [tuple(r) for q in queries for r in c.execute(text(q))]

    card = (
        "INSERT INTO cards (user_id, ref, front, back, ease, interval, repetitions, lapses, origin,"
        " created_at) SELECT id, 'Shabbat 2a:1', 'front', 'back', 2.5, 6, 2, 0, 'manual', now() FROM users"
    )
    run(
        "INSERT INTO users (username, display_name, role, password_hash, created_at, plan)"
        " VALUES ('rivka', 'Rivka', 'LEARNER', 'hash', now(), 'free')",
        "INSERT INTO notes (user_id, ref, body, created_at, updated_at)"
        " SELECT id, 'Shabbat 2a:1', 'a note', now(), now() FROM users",
        card,
        card,
        "INSERT INTO anatomies (ref, prompt_version, model, data, input_tokens, output_tokens, created_at)"
        " VALUES ('Shabbat 2a', 1, 'm', '{\"title\": \"x\"}', 1, 1, now())",
    )
    before = kept()
    assert len(before) == 5
    command.upgrade(cfg, "head")
    command.check(cfg)
    assert kept() == before
    since = (
        "UPDATE users SET configured_hash = 'hash'",
        "INSERT INTO password_resets (token_hash, user_id, created_at, expires_at)"
        " SELECT 'token', id, now(), now() FROM users",
        "INSERT INTO anatomy_reports (anatomy_id, user_id, step, body, resolved, created_at)"
        " SELECT a.id, u.id, 0, 'x', false, now() FROM anatomies a, users u",
        "UPDATE cards SET step = 3 WHERE id = (SELECT max(id) FROM cards)",
        "UPDATE notes SET request_id = 'the-name-of-a-request'",
    )
    for _ in range(2):  # there and back, and there again
        run(*since)
        command.downgrade(cfg, "0004")
        assert kept() == before
        command.upgrade(cfg, "head")
        assert kept() == before
    command.check(cfg)
    engine.dispose()


def test_an_account_from_before_counts_its_year_from_the_migration(empty_db: str) -> None:
    cfg = config(empty_db)
    command.upgrade(cfg, "0008")
    engine = create_engine(empty_db)
    with engine.begin() as c:
        c.execute(
            text(
                "INSERT INTO users (username, display_name, role, password_hash, created_at, plan)"
                " VALUES ('rivka', 'Rivka', 'LEARNER', 'hash', now() - interval '3 years', 'free')"
            )
        )
    command.upgrade(cfg, "0009")
    sessions = make_sessions(engine)
    with sessions() as s:
        assert deletion.delete_inactive(s, now()) == 0
        assert deletion.delete_inactive(s, now() + timedelta(days=364)) == 0
        assert deletion.delete_inactive(s, now() + timedelta(days=367)) == 1
    command.downgrade(cfg, "0008")
    command.upgrade(cfg, "head")
    engine.dispose()
