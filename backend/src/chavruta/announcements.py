"""What the admin tells everyone inside the app: an important change, or that the app is closing.

The policy and the terms promise both (frontend/src/legal.ts): an important change is announced in the
app, and a closing 14 days before it. So one with a day of closing is refused when the day is too near,
instead of leaving the admin to count.

One that was taken down is kept, with when it was up: that is how to know what was announced, and when.
Nothing here closes the app. On that day the admin does it.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from chavruta.db import Announcement
from chavruta.services import InvalidError, NotFoundError

#: What the terms promise before the app closes.
CLOSING_NOTICE = timedelta(days=14)


def _json(a: Announcement) -> dict[str, Any]:
    return {"id": a.id, "body": a.body, "closes_on": a.closes_on and a.closes_on.isoformat()}


def showing(s: Session) -> list[dict[str, Any]]:
    """The ones that are up: a closing first, then the newest."""
    up = s.scalars(select(Announcement).where(Announcement.removed_at.is_(None)))
    return [_json(a) for a in sorted(up, key=lambda a: (a.closes_on is None, -a.id))]


def announce(s: Session, body: str, closes_on: date | None, today: date, at: datetime) -> dict[str, Any]:
    body = body.strip()
    if closes_on is None and not body:
        raise InvalidError("an announcement needs words")
    if closes_on is not None and closes_on < today + CLOSING_NOTICE:
        reason = "closing_too_soon"
        raise InvalidError(f"a closing is announced {CLOSING_NOTICE.days} days before it", reason)
    a = Announcement(body=body, closes_on=closes_on, created_at=at)
    s.add(a)
    s.commit()
    return _json(a)


def take_down(s: Session, announcement_id: int, at: datetime) -> None:
    a = s.get(Announcement, announcement_id)
    if a is None or a.removed_at is not None:
        raise NotFoundError("no such announcement")
    a.removed_at = at
    s.commit()
