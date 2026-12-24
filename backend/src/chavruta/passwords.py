"""Changing a password, and choosing a new one when it is forgotten.

The app sends no mail (the network allowlist has no mail server, on purpose), so a person who forgot
their password asks whoever invited them: the admin issues a link in the app and passes it on
themselves. The link carries a random token, works once, for a day, and only the newest one issued
to an account works. The table holds the token's hash, as it does for a session, so neither the
database nor the admin's screen can show a link twice.

A new password, however it was chosen, signs the account out everywhere else and cancels any link
still open for it. Whatever changes a password, or issues a link, locks the account's row first, so
that two of them take turns: the second one sees what the first one did.
"""

from __future__ import annotations

import logging
import secrets
from datetime import datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from chavruta.db import PasswordReset, User, now
from chavruta.services import cancel_reset_links, end_sessions, hash_password, matches, token_hash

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


class OwnLinkError(Exception):
    """The admin asked for a link to the account they are signed in to."""


def _set(s: Session, user: User, password: str, keep: str | None = None) -> None:
    """The caller holds the account's row, so a sign-in under way sees the change (services.login)."""
    user.password_hash = hash_password(password)
    end_sessions(s, user, keep)
    cancel_reset_links(s, user)
    s.commit()


def change(s: Session, user: User, current: str, new: str, session_token: str | None) -> None:
    """A signed-in person's own change. The session it is made from goes on; the others end. The
    current password is checked against the row as it is now, and not as the request found it: a link
    used meanwhile set another one, and this change must not undo that."""
    s.refresh(user, with_for_update=True)
    if not matches(user.password_hash, current):
        s.rollback()
        raise WrongPasswordError("the current password is not right")
    _set(s, user, new, keep=session_token)


def issue_link(s: Session, user: User, by: User | None = None) -> tuple[str, datetime]:
    """A new one-time token for the account, and until when it works. It is returned here once and
    stored only as a hash. Links issued before it stop working, also one that is being issued at this
    moment by another request.

    `by` is the admin who asks for it in the app, and not for their own account: that would turn a
    session left open on some computer into the account itself, with no need for the password. The
    command line on the server (reset_link.py) has no such limit."""
    if by is not None and by.id == user.id:
        raise OwnLinkError("an account cannot issue a link for itself; change the password instead")
    s.refresh(user, with_for_update=True)
    cancel_reset_links(s, user)
    token = secrets.token_urlsafe(32)
    expires = now() + RESET_VALID
    s.add(PasswordReset(token_hash=token_hash(token), user_id=user.id, expires_at=expires))
    s.commit()
    log.warning("a link to choose a new password was issued for account %d", user.id)
    return token, expires


def use_link(s: Session, token: str, new: str) -> User:
    """Sets the new password and spends the link, in one transaction: of two requests with the same
    link, one gets through."""
    link = PasswordReset.token_hash == token_hash(token)
    # The account's row before the link's, as everywhere here: the other way round, a change of the
    # password and a link used at the same moment would each hold what the other waits for.
    user = s.scalars(
        select(User).where(User.id == select(PasswordReset.user_id).where(link).scalar_subquery())
        .with_for_update()
        .execution_options(populate_existing=True)
    ).first()  # fmt: skip
    spent = user and s.scalar(
        update(PasswordReset)
        .where(link, PasswordReset.used_at.is_(None), PasswordReset.expires_at > now())
        .values(used_at=now())
        .returning(PasswordReset.user_id)
    )
    if user is None or spent is None:
        s.rollback()
        raise ResetLinkError("this link does not work any more")
    _set(s, user, new)
    return user
