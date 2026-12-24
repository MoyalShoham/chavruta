"""A monthly cap on what the model costs, over every account together.

The quota in billing.py and the limits in services.CallLimit are per account, so more accounts mean
more spend. `CHAVRUTA_MODEL_BUDGET_PER_MONTH` (US dollars) bounds the whole server: `BudgetLLM` wraps
the live client, adds up the price of every call by day in the database, and refuses the next call
once the month's total has reached the budget. A replayed recording costs nothing and never gets here.

The check is before a call and the price is known only after it, so calls already on their way can
pass the budget by their own price: cents, not dollars. A call that fails or times out reports no
usage and is not counted, so set a spend limit on the API key's workspace as well.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from datetime import date
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session, sessionmaker

from chavruta.db import ModelSpend
from chavruta.llm import ANSWER_MODEL, CLASSIFIER_MODEL, LLM

#: US dollars per million tokens (input, output), which is also micro-dollars per token. Update it
#: with the models in llm.py. A model that is not here is counted at the highest price.
PRICES: dict[str, tuple[float, float]] = {
    ANSWER_MODEL: (4.0, 20.0),
    CLASSIFIER_MODEL: (0.10, 0.50),
}


class BudgetExceededError(Exception):
    """The server's model budget for this month is spent."""


def cost(model: str, usage: dict[str, Any]) -> int:
    """The price of one call in micro-dollars, rounded up. Tokens written to the cache cost 1.25
    times the input price; tokens read from it are counted at the full price, so this errs high."""
    price_in, price_out = PRICES.get(model) or max(PRICES.values())
    tokens_in = (
        (usage.get("input_tokens") or 0)
        + (usage.get("cache_read_input_tokens") or 0)
        + 1.25 * (usage.get("cache_creation_input_tokens") or 0)
    )
    return math.ceil(tokens_in * price_in + (usage.get("output_tokens") or 0) * price_out)


def spent(s: Session, today: date) -> int:
    """Micro-dollars spent since the first of the month."""
    total = s.scalar(
        select(func.sum(ModelSpend.micro_usd)).where(
            ModelSpend.day >= today.replace(day=1), ModelSpend.day <= today
        )
    )
    return int(total or 0)


def record(s: Session, today: date, micro_usd: int) -> None:
    stmt = pg_insert(ModelSpend).values(day=today, micro_usd=micro_usd)
    s.execute(
        stmt.on_conflict_do_update(
            index_elements=[ModelSpend.day], set_={"micro_usd": ModelSpend.micro_usd + micro_usd}
        )
    )
    s.commit()


class BudgetLLM:
    def __init__(
        self, inner: LLM, sessions: sessionmaker[Session], usd_per_month: float, today: Callable[[], date]
    ) -> None:
        self.inner = inner
        self.sessions = sessions
        self.budget = round(usd_per_month * 1_000_000)
        self.today = today

    def create(self, request: dict[str, Any]) -> dict[str, Any]:
        with self.sessions() as s:
            if spent(s, self.today()) >= self.budget:
                raise BudgetExceededError("this server's model budget for the month is used up")
        response = self.inner.create(request)
        with self.sessions() as s:
            record(s, self.today(), cost(str(request.get("model")), response.get("usage") or {}))
        return response
