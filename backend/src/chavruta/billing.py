"""Subscriptions: who may use the model, how much, and the payment provider that says who paid.

With billing off (`CHAVRUTA_BILLING=false`, the default for running it yourself) every account may
use the model, up to the spend limit in services.CallLimit. With billing on:

- reading costs nothing and needs no subscription: every daf, its commentaries and connections,
  the four hand-drawn anatomies and every anatomy already written and stored;
- an account without a subscription (the free plan) has a small quota of model calls, per day and
  per month, kept in the database: questions (ask and chavruta mode), a line explained on the daf,
  and card suggestions;
- writing a new anatomy, the most expensive call, needs a subscription;
- a subscriber, and the admin, have no quota beyond the spend limit.

Payments are taken by Paddle Billing, a merchant of record: it charges the card, handles VAT, and
pays out to an Israeli bank account (Stripe does not open accounts for Israeli businesses, and
Lemon Squeezy takes no new sellers). The app never sees a card. It asks Paddle for a checkout link
for the account (`checkout_url`), and Paddle tells it by webhook when a subscription starts,
renews, lapses or ends (`apply_event`); the webhook is signed, and checked before anything is read.
"""

from __future__ import annotations

import hashlib
import hmac
import time
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from chavruta.db import AiUsage, Role, Tier, User

#: Paddle keeps a subscription active while it retries a failed renewal (past_due); the account
#: keeps its plan for a few days past the period's end while it does.
GRACE = timedelta(days=3)
ACTIVE = {"active", "trialing", "past_due"}


class QuotaExceededError(Exception):
    """The free plan's model calls for today or this month are spent."""


class SubscriptionRequiredError(Exception):
    """This feature is for subscribers."""


class BillingNotConfiguredError(Exception):
    pass


class BillingError(Exception):
    """Paddle could not be reached, or answered with an error."""


def is_subscriber(user: User, at: datetime) -> bool:
    if Role(user.role) == Role.ADMIN:
        return True
    if user.plan != Tier.PRO.value:
        return False
    return user.plan_until is None or user.plan_until + GRACE > at


@dataclass(frozen=True)
class Usage:
    today: int
    month: int
    per_day: int
    per_month: int

    @property
    def left(self) -> int:
        return max(0, min(self.per_day - self.today, self.per_month - self.month))

    def json(self) -> dict[str, int]:
        return {
            "today": self.today,
            "month": self.month,
            "per_day": self.per_day,
            "per_month": self.per_month,
            "left": self.left,
        }


def usage(s: Session, user: User, today: date, per_day: int, per_month: int) -> Usage:
    rows = s.execute(
        select(AiUsage.day, AiUsage.calls).where(
            AiUsage.user_id == user.id, AiUsage.day >= today.replace(day=1), AiUsage.day <= today
        )
    ).all()
    return Usage(
        today=sum(c for d, c in rows if d == today),
        month=sum(c for _, c in rows),
        per_day=per_day,
        per_month=per_month,
    )


def check_quota(s: Session, user: User, today: date, per_day: int, per_month: int) -> Usage:
    """Raises QuotaExceededError if the free plan has no call left; otherwise returns the usage."""
    u = usage(s, user, today, per_day, per_month)
    if u.left <= 0:
        raise QuotaExceededError(
            "today's free questions are used up"
            if u.today >= per_day
            else "this month's free questions are used up"
        )
    return u


def reserve_call(s: Session, user: User, today: date, per_day: int, per_month: int) -> None:
    """Counts one model call before it is made, or raises QuotaExceededError if the free plan has none
    left. The check and the count are one step: the account's row is locked for the length of this
    transaction, so calls sent together cannot all pass on the same last question. The model is asked
    after the commit, with nothing locked. A call that fails is given back with `release_call`; if the
    server dies in between, the question stays counted for that day, and is free again when the day
    and the month turn, like any other."""
    # "no key update": the rows the account adds elsewhere (a note, a conversation) do not wait for it
    s.execute(select(User.id).where(User.id == user.id).with_for_update(key_share=True))
    try:
        check_quota(s, user, today, per_day, per_month)
    except QuotaExceededError:
        s.commit()  # nothing was written: let go of the row
        raise
    stmt = pg_insert(AiUsage).values(user_id=user.id, day=today, calls=1)
    s.execute(
        stmt.on_conflict_do_update(
            index_elements=[AiUsage.user_id, AiUsage.day], set_={"calls": AiUsage.calls + 1}
        )
    )
    s.commit()


def release_call(s: Session, user_id: int, day: date) -> None:
    """Gives back a call reserved on `day` that got no answer, so a failure costs no question."""
    s.rollback()  # whatever the failed call left open
    s.execute(
        update(AiUsage)
        .where(AiUsage.user_id == user_id, AiUsage.day == day)
        .values(calls=func.greatest(AiUsage.calls - 1, 0))
    )
    s.commit()


def set_plan(s: Session, user: User, plan: Tier, until: datetime | None) -> None:
    user.plan = plan.value
    user.plan_until = until
    s.commit()


# ---- Paddle --------------------------------------------------------------------------------------------


def verify_signature(header: str | None, body: bytes, secret: str, now: float | None = None) -> bool:
    """Paddle-Signature: `ts=<unix>;h1=<hex>`, an HMAC-SHA256 of `<ts>:<raw body>` with the endpoint's
    secret. More than one h1 during a secret rotation; a timestamp older than five minutes is refused,
    so a captured request cannot be replayed later."""
    if not header or not secret:
        return False
    parts: dict[str, list[str]] = {}
    for item in header.split(";"):
        key, _, value = item.strip().partition("=")
        parts.setdefault(key, []).append(value)
    try:
        ts = int(parts["ts"][0])
    except (KeyError, ValueError):
        return False
    if abs((now if now is not None else time.time()) - ts) > 300:
        return False
    expected = hmac.new(secret.encode(), f"{ts}:".encode() + body, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, h) for h in parts.get("h1", []))


def _parse_time(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _account_for(s: Session, data: dict[str, Any]) -> User | None:
    custom = data.get("custom_data") or {}
    user_id = custom.get("user_id") if isinstance(custom, dict) else None
    if isinstance(user_id, str | int) and str(user_id).isdigit():
        user = s.get(User, int(user_id))
        if user is not None:
            return user
    for column, key in (
        (User.billing_subscription_id, "id"),
        (User.billing_customer_id, "customer_id"),
    ):
        value = data.get(key)
        if isinstance(value, str) and value:
            user = s.scalars(select(User).where(column == value)).first()
            if user is not None:
                return user
    return None


def apply_event(s: Session, event: dict[str, Any]) -> str:
    """Applies a subscription event from Paddle to its account. Returns what happened, for the log
    and the tests. Events other than subscription.* are acknowledged and ignored."""
    kind = str(event.get("event_type", ""))
    data = event.get("data")
    if not kind.startswith("subscription.") or not isinstance(data, dict):
        return "ignored"
    user = _account_for(s, data)
    if user is None:
        return "no account"
    occurred = _parse_time(event.get("occurred_at"))
    if occurred and user.billing_event_at and occurred < user.billing_event_at:
        return "stale"  # Paddle does not promise order; a newer event was applied already
    status = str(data.get("status", ""))
    period = data.get("current_billing_period") or {}
    ends = _parse_time(period.get("ends_at")) if isinstance(period, dict) else None
    user.billing_subscription_id = str(data.get("id") or user.billing_subscription_id or "") or None
    user.billing_customer_id = str(data.get("customer_id") or user.billing_customer_id or "") or None
    user.billing_event_at = occurred or user.billing_event_at
    if status in ACTIVE:
        user.plan, user.plan_until = Tier.PRO.value, ends
    else:  # canceled, paused
        user.plan, user.plan_until = Tier.FREE.value, None
    s.commit()
    return f"{user.username}: {user.plan}"


class Paddle:
    """The two calls the app makes to Paddle's API: a checkout for an account, and a link to the
    customer portal where a subscriber updates a card or cancels."""

    def __init__(self, api_key: str, price_id: str, sandbox: bool = True, client: Any = None) -> None:
        from chavruta.net import http_client

        self.api_key, self.price_id = api_key, price_id
        self.base = "https://sandbox-api.paddle.com" if sandbox else "https://api.paddle.com"
        self.client = client or http_client(timeout=20.0)

    def _post(self, path: str, body: dict[str, Any]) -> dict[str, Any]:
        import httpx2 as httpx

        try:
            r = self.client.post(
                self.base + path, json=body, headers={"Authorization": f"Bearer {self.api_key}"}
            )
        except httpx.HTTPError as e:
            raise BillingError("Paddle could not be reached") from e
        if r.status_code >= 400:
            raise BillingError(f"Paddle answered {r.status_code}")
        data: dict[str, Any] = r.json().get("data") or {}
        return data

    def checkout_url(self, user: User) -> str:
        """A transaction for the subscription's price, tied to the account by custom_data (Paddle
        copies it to the subscription the checkout creates). Its checkout.url opens Paddle's checkout
        on the default payment link set in Paddle's dashboard."""
        data = self._post(
            "/transactions",
            {
                "items": [{"price_id": self.price_id, "quantity": 1}],
                "custom_data": {"user_id": str(user.id)},
                **({"customer_id": user.billing_customer_id} if user.billing_customer_id else {}),
            },
        )
        url = (data.get("checkout") or {}).get("url")
        if not url:
            raise BillingError("Paddle returned no checkout link; set a default payment link in Paddle")
        return str(url)

    def portal_url(self, user: User) -> str:
        if not user.billing_customer_id:
            raise BillingError("this account has no subscription to manage")
        data = self._post(f"/customers/{user.billing_customer_id}/portal-sessions", {})
        url = ((data.get("urls") or {}).get("general") or {}).get("overview")
        if not url:
            raise BillingError("Paddle returned no portal link")
        return str(url)
