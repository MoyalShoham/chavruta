"""Deleting an account with everything in it: when its owner asks, and when nobody signed in to it for
a year, which the privacy policy promises (CHAVRUTA_LEGAL).

Everything an account holds (its questions and answers, notes, cards and their reviews, plans, usage,
sessions and reset links) refers to it with ON DELETE CASCADE, so the database removes it in the same
statement. What stays is what an anatomy keeps for everyone: who wrote it and who reported a mistake in
it becomes empty, and the text of the report stays.

"Signed in" is a session that was opened: with the password, by signing up, or with a reset link
(`services.open_session` writes the time). Reading as a guest is not, and neither is a wrong password.
An account from before the time was kept counts from the day it began to be (migration 0009).

Never deleted here: the two built-in accounts, which the configuration would open again; any admin;
and an account with a subscription, which is paid for whether or not it is used.
"""

from __future__ import annotations

import logging
import threading
import time
from datetime import datetime, timedelta

from sqlalchemy import CursorResult, and_, delete, func, literal, or_
from sqlalchemy.orm import Session, sessionmaker

from chavruta.billing import GRACE
from chavruta.db import LoginSession, Role, Tier, User, now
from chavruta.passwords import WrongPasswordError
from chavruta.services import BUILT_IN, ConflictError, matches

INACTIVE_MONTHS = 12
#: How long the record of a sign-in stays after its session ended, as the server's logs do.
SESSIONS_KEPT = timedelta(days=30)
EVERY = timedelta(days=1)
log = logging.getLogger(__name__)


def delete_inactive(s: Session, at: datetime) -> int:
    """Deletes every account last signed in to more than INACTIVE_MONTHS calendar months before `at`,
    and returns how many. One statement: PostgreSQL checks the row again if someone is signing in at
    this very moment, so whichever comes first holds."""
    subscriber = and_(
        User.plan == Tier.PRO.value, or_(User.plan_until.is_(None), User.plan_until > at - GRACE)
    )
    result = s.execute(
        delete(User)
        .where(
            User.role == Role.LEARNER.value,
            User.username.not_in(BUILT_IN),
            User.last_sign_in_at < literal(at) - func.make_interval(0, INACTIVE_MONTHS),
            ~subscriber,
        )
        .execution_options(synchronize_session=False)
    )
    assert isinstance(result, CursorResult)
    s.commit()
    return int(result.rowcount)


def delete_old_sessions(s: Session, at: datetime) -> None:
    s.execute(
        delete(LoginSession)
        .where(LoginSession.expires_at < at - SESSIONS_KEPT)
        .execution_options(synchronize_session=False)
    )
    s.commit()


def delete_account(s: Session, user: User, password: str, at: datetime) -> None:
    """The owner's own request, with the password: a session left open on some computer is not enough."""
    s.refresh(user, with_for_update=True)
    if not matches(user.password_hash, password):
        s.rollback()
        raise WrongPasswordError("the password is not right")
    if user.role != Role.LEARNER or user.username in BUILT_IN:
        raise ConflictError("this account belongs to the server's configuration", "account_kept")
    paid = user.plan == Tier.PRO.value and (user.plan_until is None or user.plan_until > at - GRACE)
    if paid and user.billing_subscription_id is not None:
        raise ConflictError("cancel the subscription before deleting the account", "subscription_open")
    s.execute(delete(User).where(User.id == user.id).execution_options(synchronize_session=False))
    s.commit()


def run(sessions: sessionmaker[Session], at: datetime | None = None) -> None:
    """One round. A failure is logged and waits for the next one: it must not stop the app."""
    at = at or now()
    try:
        with sessions() as s:
            deleted = delete_inactive(s, at)
            delete_old_sessions(s, at)
        if deleted:
            log.warning("accounts deleted after %d months without a sign-in: %d", INACTIVE_MONTHS, deleted)
    except Exception:
        log.exception("inactive accounts could not be deleted")


def start(sessions: sessionmaker[Session]) -> threading.Thread:
    """A round now and one every day, for as long as the app runs."""

    def rounds() -> None:
        while True:
            run(sessions)
            time.sleep(EVERY.total_seconds())

    thread = threading.Thread(target=rounds, name="deletion", daemon=True)
    thread.start()
    return thread
