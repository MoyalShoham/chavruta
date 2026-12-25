"""Failures a learner can meet, each with a stable `reason` the app turns into a sentence.

Every expected failure is answered as {"detail": ..., "reason": ...}. `detail` is English for whoever
reads the API; `reason` is what the frontend goes by (frontend/src/errors.ts has the Hebrew and the
English). What an operator needs to find the cause goes to the log, with no key, token or question
in it.

A route may raise `Problem` itself. The failures that can come out of any route that uses the model or
Sefaria (Claude's API down or refusing the key, no recording, the budget, Sefaria unreachable) are
turned into one here, so a new route gets them without writing anything.
"""

from __future__ import annotations

import logging
import re

import anthropic
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from chavruta.budget import BudgetExceededError
from chavruta.guests import GuestBusyError, GuestLimitError
from chavruta.llm import MissingRecordingError, ModelAnswerError, NoKeyError
from chavruta.sefaria import SefariaError
from chavruta.shas import DafError

log = logging.getLogger(__name__)


class Problem(HTTPException):
    def __init__(self, status: int, reason: str, detail: str) -> None:
        super().__init__(status, detail)
        self.reason = reason


_KEY = re.compile(r"sk-[A-Za-z0-9_\-]{6,}")


def _for_log(text: str) -> str:
    return _KEY.sub("[key]", " ".join(text.split()))[:300]


def model_problem(e: Exception, what: str = "answer") -> Problem:
    """What went wrong with a call to Claude's API: what the learner can do about it, and in the log
    what the operator can."""
    if isinstance(e, anthropic.APITimeoutError):  # a kind of connection error, so it comes first
        status, reason, why = 504, "model_timeout", "it took too long"
    elif isinstance(e, anthropic.APIConnectionError):
        status, reason, why = 502, "model_unreachable", "it could not be reached"
    elif isinstance(e, anthropic.APIStatusError):
        code = e.status_code
        if code in (408, 409, 429) or code >= 500:
            status, reason, why = 503, "model_busy", "it is overloaded or limiting calls"
        elif code in (401, 402, 403, 404) or "credit balance" in str(e.message).lower():
            status, reason, why = 503, "model_unavailable", "this server's access to it does not work"
        else:
            status, reason, why = 502, "model_rejected", "it did not accept the request"
    else:  # no key, or an answer the SDK could not read
        status, reason, why = 503, "model_unavailable", "this server's access to it does not work"
    log.error(
        "Claude's API did not %s (%s): %s %s, request id %s: %s",
        what,
        reason,
        type(e).__name__,
        getattr(e, "status_code", "-"),
        getattr(e, "request_id", None) or "-",
        _for_log(str(e)),
    )
    return Problem(status, reason, f"Claude's API did not {what}: {why}")


#: A field that breaks its own rule, by the reason that explains the rule.
_FIELDS = {
    "username": "username_rules",
    "password": "password_rules",
    "new_password": "password_rules",
    "word": "not_a_word",
}


def _invalid(path: str, exc: RequestValidationError) -> JSONResponse:
    """422 with the fields and what is wrong with them, and never the values: one may be a password."""
    problems = [(str(e["loc"][-1]) if e["loc"] else "body", str(e["msg"])) for e in exc.errors()]
    reason = next((_FIELDS[name] for name, _ in problems if name in _FIELDS), "invalid")
    if path == "/api/session":  # signing in, the rules of a new password do not help
        reason = "wrong_credentials"
    detail = "; ".join(f"{name}: {message}" for name, message in problems)
    return JSONResponse({"detail": detail, "reason": reason}, status_code=422)


def install(app: FastAPI) -> None:
    def answer(p: Problem) -> JSONResponse:
        return JSONResponse({"detail": p.detail, "reason": p.reason}, status_code=p.status_code)

    @app.exception_handler(Problem)
    def problem(request: Request, exc: Problem) -> JSONResponse:
        return answer(exc)

    @app.exception_handler(RequestValidationError)
    def invalid(request: Request, exc: RequestValidationError) -> JSONResponse:
        return _invalid(request.url.path, exc)

    @app.exception_handler(BudgetExceededError)
    def over_budget(request: Request, exc: BudgetExceededError) -> JSONResponse:
        return answer(Problem(503, "budget", str(exc)))

    @app.exception_handler(anthropic.AnthropicError)
    def model_failed(request: Request, exc: anthropic.AnthropicError) -> JSONResponse:
        return answer(model_problem(exc))

    @app.exception_handler(NoKeyError)
    def no_key(request: Request, exc: NoKeyError) -> JSONResponse:
        return answer(model_problem(exc))

    @app.exception_handler(ModelAnswerError)
    def bad_answer(request: Request, exc: ModelAnswerError) -> JSONResponse:
        log.error("the model's answer could not be used: %s", _for_log(str(exc)))
        return answer(Problem(502, "model_answer", "the model's answer could not be used"))

    @app.exception_handler(MissingRecordingError)
    def not_recorded(request: Request, exc: MissingRecordingError) -> JSONResponse:
        return answer(Problem(503, "no_model", "No API key is configured, so the model is not available."))

    @app.exception_handler(SefariaError)
    def sefaria_down(request: Request, exc: SefariaError) -> JSONResponse:
        log.warning("Sefaria: %s", _for_log(str(exc)))
        return answer(Problem(502, "sefaria", "Sefaria could not be reached; try again later"))

    @app.exception_handler(DafError)
    def no_open_text(request: Request, exc: DafError) -> JSONResponse:
        return answer(Problem(404, "no_open_text", str(exc)))

    @app.exception_handler(GuestLimitError)
    def slow_down(request: Request, exc: GuestLimitError) -> JSONResponse:
        return answer(Problem(429, "guest_limit", str(exc)))

    @app.exception_handler(GuestBusyError)
    def busy(request: Request, exc: GuestBusyError) -> JSONResponse:
        return answer(Problem(503, "guest_busy", str(exc)))
