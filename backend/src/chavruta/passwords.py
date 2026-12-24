"""Changing a password, and choosing a new one when it is forgotten.

The app sends no mail (the network allowlist has no mail server, on purpose), so a person who forgot
their password asks whoever invited them: the admin issues a link in the app and passes it on
themselves. The link carries a random token, works once, for a day, and only the newest one issued
to an account works. The table holds the token's hash, as it does for a session, so neither the
database nor the admin's screen can show a link twice.

A new password, however it was chosen, signs the account out everywhere else and cancels any link
still open for it.
"""

from __future__ import annotations

import logging
import secrets
from datetime import datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from chavruta.db import PasswordReset, User, now
from chavruta.services import end_sessions, hash_password, matches, token_hash

#: The page of the app that takes the link. The token follows a "#": a browser sends that part to no
#: server, so it is in no access log and in no Referer.
RESET_PATH = "/reset"
RESET_VALID = timedelta(hours=24)
MIN_LENGTH = 10
MAX_LENGTH = 200
log = logging.getLogger(__name__)


class WrongPasswordError(Exception):
    """The current password was not right."""


class ResetLinkError(Exception):
    """The link was used, replaced by a newer one, is past its day, or never existed. It is not said
    which: the answer to all of them is a new link."""


def _set(s: Session, user: User, password: str, keep: str | None = None) -> None:
    user.password_hash = hash_password(password)
    s.flush()  # locks the account's row: a sign-in that is under way sees the change (services.login)
    end_sessions(s, user, keep)
    _cancel_links(s, user)
    s.commit()


def _cancel_links(s: Session, user: User) -> None:
    s.execute(
        update(PasswordReset)
        .where(PasswordReset.user_id == user.id, PasswordReset.used_at.is_(None))
        .values(used_at=now())
    )


def change(s: Session, user: User, current: str, new: str, session_token: str | None) -> None:
    """A signed-in person's own change. The session it is made from goes on; the others end."""
    if not matches(user.password_hash, current):
        raise WrongPasswordError("the current password is not right")
    _set(s, user, new, keep=session_token)


def issue_link(s: Session, user: User) -> tuple[str, datetime]:
    """A new one-time token for the account, and until when it works. It is returned here once and
    stored only as a hash. Links issued before it stop working."""
    _cancel_links(s, user)
    token = secrets.token_urlsafe(32)
    expires = now() + RESET_VALID
    s.add(PasswordReset(token_hash=token_hash(token), user_id=user.id, expires_at=expires))
    s.commit()
    log.warning("a link to choose a new password was issued for account %d", user.id)
    return token, expires


def use_link(s: Session, token: str, new: str) -> User:
    """Sets the new password and spends the link, in one transaction: of two requests with the same
    link, one gets through."""
    user_id = s.scalar(
        update(PasswordReset)
        .where(
            PasswordReset.token_hash == token_hash(token),
            PasswordReset.used_at.is_(None),
            PasswordReset.expires_at > now(),
        )
        .values(used_at=now())
        .returning(PasswordReset.user_id)
    )
    user = s.scalars(select(User).where(User.id == user_id)).first() if user_id is not None else None
    if user is None:
        s.rollback()
        raise ResetLinkError("this link does not work any more")
    _set(s, user, new)
    return user
