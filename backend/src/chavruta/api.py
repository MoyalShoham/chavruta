"""HTTP API for the study dashboard.

- Sign-in sets an HttpOnly, SameSite=Strict cookie holding a random token; the server keeps its hash
  and revokes it on sign-out. State-changing requests must also send X-Chavruta-Client (CSRF).
- From candle lighting to havdalah every endpoint except /api/status and /api/health answers 423:
  the app is closed on Shabbat and Yom Tov in the backend, not only on screen. (The payment
  provider's webhook is not a learner's request, and is answered then too.)
- With billing on, a model call by an account without a subscription is counted against the free
  plan's quota before it is made and given back if it fails, and answered 402 when the quota is
  spent (billing.py).
- With a monthly model budget, a call past it is answered 503 with "reason": "budget" (budget.py).
- Every route needs an account unless guests.py names it: `gate` runs before all of them. Reading is
  open to guests while CHAVRUTA_GUEST_READING is on; nothing they can reach calls the model.
- Every expected failure carries a machine-readable "reason" (problems.py).
"""

from __future__ import annotations

import hmac
import json
import logging
import threading
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field, replace
from datetime import date, datetime
from typing import Annotated, Any
from zoneinfo import ZoneInfo

import anthropic
from fastapi import Depends, FastAPI, HTTPException, Path, Query, Request, Response
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel, Field, ValidationInfo, field_validator
from sqlalchemy.orm import Session, sessionmaker
from starlette.concurrency import run_in_threadpool
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint

from chavruta import (
    anatomy,
    announcements,
    billing,
    deletion,
    dictionary,
    guests,
    passwords,
    problems,
    services,
)
from chavruta.answer import Chavruta
from chavruta.config import Settings
from chavruta.corpus import Chunk
from chavruta.db import Role, Tier, User
from chavruta.hebcal import Schedule, Status
from chavruta.library import Library
from chavruta.llm import LLM, MissingRecordingError
from chavruta.problems import Problem
from chavruta.scope import Strictness
from chavruta.sefaria import SefariaClient, SefariaError
from chavruta.shas import DafError, DafReader, Shas

COOKIE = "chavruta_session"
CLIENT_HEADER = "X-Chavruta-Client"
VIEWER_HEADER = "X-Chavruta-Viewer"
REF_PATTERN = r"^[A-Za-z0-9 ,.:'\-]{1,200}$"
#: the app's own name for a request, sent again with it when the answer was lost
REQUEST_ID = r"^[A-Za-z0-9\-]{16,64}$"
WEBHOOK_PATH = "/api/billing/paddle"
OPEN_PATHS = ("/api/status", "/api/health", "/api/legal", WEBHOOK_PATH)
PASSWORDS = ("password", "current", "new_password")
log = logging.getLogger(__name__)


class Body(BaseModel):
    """What a request sends. PostgreSQL's text cannot hold a NUL character, and nobody types one: it
    comes along with a paste, so it is dropped, here for every field, instead of failing the request
    when it is stored. A password is taken as it is; only its hash is stored."""

    @field_validator("*", mode="before")
    @classmethod
    def _without_nul(cls, value: Any, info: ValidationInfo) -> Any:
        return (
            value.replace("\0", "") if isinstance(value, str) and info.field_name not in PASSWORDS else value
        )


class Login(Body):
    username: str = Field(min_length=1, max_length=60)
    password: str = Field(min_length=1, max_length=200)


class SignupIn(Body):
    username: str = Field(pattern=services.USERNAME_PATTERN)
    password: str = Field(min_length=passwords.MIN_LENGTH, max_length=passwords.MAX_LENGTH)
    display_name: str = Field(default="", max_length=120)
    code: str = Field(default="", max_length=200)
    #: The box under the notice, which nothing ticks but the person (required with `legal`).
    consent: bool = False


class PasswordIn(Body):
    current: str = Field(min_length=1, max_length=passwords.MAX_LENGTH)
    new_password: str = Field(min_length=passwords.MIN_LENGTH, max_length=passwords.MAX_LENGTH)


class DeleteAccountIn(Body):
    password: str = Field(min_length=1, max_length=passwords.MAX_LENGTH)


class PasswordResetIn(Body):
    token: str = Field(min_length=1, max_length=200)
    new_password: str = Field(min_length=passwords.MIN_LENGTH, max_length=passwords.MAX_LENGTH)


class AccountPlanIn(Body):
    plan: Tier
    until: datetime | None = None


class AskIn(Body):
    question: str = Field(min_length=1, max_length=2000)
    conversation_id: int | None = Field(default=None, ge=1, le=2**31 - 1)
    mode: str = Field(default="ask", pattern="^(ask|chavruta|explain)$")
    anchor_ref: str | None = Field(default=None, pattern=REF_PATTERN)
    #: made up by the client for each question, and the same when it sends that question again
    request_id: str | None = Field(default=None, pattern=REQUEST_ID)


class NoteIn(Body):
    ref: str = Field(pattern=REF_PATTERN)
    body: str = Field(min_length=1, max_length=10_000)


class NewNoteIn(NoteIn):
    #: made up by the client for each note, and the same when it sends that note again
    request_id: str | None = Field(default=None, pattern=REQUEST_ID)


class CardIn(Body):
    ref: str = Field(pattern=REF_PATTERN)
    front: str = Field(min_length=1, max_length=1000)
    back: str = Field(min_length=1, max_length=2000)
    origin: str = Field(default="manual", pattern="^(manual|suggested)$")
    # made from this step of the amud's anatomy, counted from 0; `ref` is then the step's line
    step: int | None = Field(default=None, ge=0, le=99)


class ReviewIn(Body):
    grade: int = Field(ge=0, le=5)


class PlanIn(Body):
    kind: str = Field(pattern="^(daf_yomi|work)$")
    work_title: str | None = Field(default=None, max_length=200)
    per_day: int = Field(default=1, ge=1, le=50)
    start_date: date | None = None


class ProgressIn(Body):
    unit: str = Field(pattern=REF_PATTERN)


class AnatomyIn(Body):
    ref: str = Field(pattern=REF_PATTERN)


class ReportIn(Body):
    ref: str = Field(pattern=REF_PATTERN)
    step: int | None = Field(default=None, ge=0, le=200)
    body: str = Field(min_length=1, max_length=2000)


class AnatomyReviewIn(Body):
    ref: str = Field(pattern=REF_PATTERN)
    status: str = Field(pattern="^(draft|reviewed)$")


class CorrectionIn(Body):
    ref: str = Field(pattern=REF_PATTERN)
    step: int = Field(ge=0, le=200)
    field: str = Field(pattern="^(kind|who|title|gloss)$")
    value: str = Field(min_length=1, max_length=2000)


class EnabledIn(Body):
    enabled: bool


class AnnouncementIn(Body):
    """A change, in the admin's words; or a closing, by its day, with words of theirs or none."""

    body: str = Field(default="", max_length=1000)
    closes_on: date | None = None


class StrictnessIn(Body):
    strictness: str = Field(pattern="^(strict|balanced|lenient)$")


@dataclass
class AppState:
    settings: Settings
    sessions: sessionmaker[Session]
    library: Library
    llm: LLM
    bot: Chavruta
    schedule: Schedule
    sefaria: SefariaClient
    tz: ZoneInfo
    throttle: services.Throttle
    limits: services.CallLimit
    now: Callable[[], datetime]
    lock: threading.Lock
    shas: Shas = field(default_factory=Shas.load)  # every daf of the Bavli, readable from Sefaria
    paddle: billing.Paddle | None = None  # None until Paddle's key and price are configured
    guests: guests.GuestLimits = field(default_factory=guests.GuestLimits)
    asking: services.OneAtATime = field(default_factory=services.OneAtATime)  # one question sent twice


class CsrfMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        unsafe = request.method not in ("GET", "HEAD", "OPTIONS")
        path = request.url.path
        # The webhook comes from Paddle, not from a browser: its signature stands in for the header.
        if (
            unsafe
            and path.startswith("/api/")
            and path != WEBHOOK_PATH
            and not request.headers.get(CLIENT_HEADER)
        ):
            return JSONResponse({"detail": f"missing {CLIENT_HEADER} header"}, status_code=403)
        return await call_next(request)


def status_of(state: AppState) -> Status:
    if state.settings.closing == "closed":
        return Status(True, None, "Closed by configuration", "סגור לפי הגדרה", "config")
    return state.schedule.status(state.now())


def _status_json(st: Status) -> dict[str, Any]:
    return {
        "closed": st.closed,
        "until": st.until.isoformat() if st.until else None,
        "reason": st.reason,
        "reason_he": st.reason_he,
        "source": st.source,
    }


class ClosedMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        path = request.url.path
        if path.startswith("/api/") and path not in OPEN_PATHS:
            state: AppState = request.app.state.chavruta
            # The schedule may refresh from Hebcal: keep that blocking call off the event loop.
            st = await run_in_threadpool(status_of, state)
            if st.closed:
                return JSONResponse(
                    {"detail": "closed for Shabbat or Yom Tov", **_status_json(st)}, status_code=423
                )
        return await call_next(request)


def get_state(request: Request) -> AppState:
    state: AppState = request.app.state.chavruta
    return state


def get_session(request: Request) -> Iterator[Session]:
    with get_state(request).sessions() as s:
        yield s


Db = Annotated[Session, Depends(get_session)]
State = Annotated[AppState, Depends(get_state)]


def get_viewer(request: Request, s: Db) -> User | None:
    """Who is signed in, or None for a guest. Looked up once per request."""
    if not hasattr(request.state, "viewer"):
        token = request.cookies.get(COOKIE)
        request.state.viewer = services.user_for(s, token) if token else None
    viewer: User | None = request.state.viewer
    return viewer


def gate(request: Request, response: Response, s: Db, st: State) -> None:
    """Runs before every route: closed to anyone without an account, unless guests.py opens it. What a
    guest reads says that it was read as a guest, so that an app whose session ended meanwhile does not
    take a daf without its notes for one that has none."""
    route = (request.method, request.scope["route"].path)
    if route in guests.OPEN or get_viewer(request, s) is not None:
        return
    if route not in guests.READS or not st.settings.guest_reading:
        raise Problem(401, "sign_in", "sign in first")
    st.guests.take(client_address(request, st.settings.trust_proxy))
    response.headers[VIEWER_HEADER] = "guest"


def get_user(user: Annotated[User | None, Depends(get_viewer)]) -> User:
    if user is None:
        raise Problem(401, "sign_in", "sign in first")
    return user


Me = Annotated[User, Depends(get_user)]
#: On a route that guests may read: the account, or None.
Viewer = Annotated[User | None, Depends(get_viewer)]


def guarded(fn: Callable[[], Any]) -> Any:
    try:
        return fn()
    except services.NotFoundError as e:
        raise Problem(404, e.reason, str(e)) from e
    except services.ForbiddenError as e:
        raise Problem(403, "admin_only", str(e)) from e
    except services.ConflictError as e:
        raise Problem(409, e.reason, str(e)) from e
    except services.InvalidError as e:
        raise Problem(422, e.reason, str(e)) from e


def create_app(state: AppState) -> FastAPI:
    app = FastAPI(
        title="chavruta",
        docs_url=None,  # FastAPI's own routes for them run no dependency, and so would skip the gate
        openapi_url=None,
        redoc_url=None,
        dependencies=[Depends(gate)],
    )
    app.add_middleware(ClosedMiddleware)
    app.add_middleware(CsrfMiddleware)
    app.state.chavruta = state

    problems.install(app)

    @contextmanager
    def fetching(request: Request, st: AppState, viewer: User | None, s: Session) -> Iterator[None]:
        """Around what may ask Sefaria. What a guest makes this server ask is limited; an account is not.
        No one holds a connection to the database meanwhile: there are 20 of them, and Sefaria may hang."""
        s.commit()
        if viewer is not None:
            yield
            return
        with st.guests.fetching(client_address(request, st.settings.trust_proxy)):
            yield

    if state.settings.api_docs:

        @app.get("/api/openapi.json", include_in_schema=False)
        def openapi() -> dict[str, Any]:
            return app.openapi()

        @app.get("/api/docs", include_in_schema=False)
        def docs() -> HTMLResponse:
            return get_swagger_ui_html(openapi_url="/api/openapi.json", title="chavruta")

    # ---- status and session --------------------------------------------------------------------

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/api/status")
    def status(s: Db, st: State) -> dict[str, Any]:
        now = status_of(st)
        return {
            **_status_json(now),
            "signup": st.settings.signup,
            "signup_code": st.settings.signup and st.settings.secret("signup_code") is not None,
            "billing": st.settings.billing,
            "guest_reading": st.settings.guest_reading,
            "legal": st.settings.legal,
            # with what the app asks every minute anyway, so that one reaches whoever has it open
            "announcements": [] if now.closed else announcements.showing(s),
        }

    @app.get("/api/legal")
    def legal(st: State) -> dict[str, Any]:
        """What the policy and the terms leave to be filled in on the server; null is not filled in."""
        if not st.settings.legal:
            raise Problem(404, "not_found", "there is no policy on this server")
        return {
            "updated": st.settings.legal_updated and st.settings.legal_updated.isoformat(),
            "business_number": st.settings.legal_business_number or None,
            "postal_address": st.settings.legal_postal_address or None,
            "hosting": st.settings.legal_hosting or None,
        }

    @app.post("/api/session")
    def login(body: Login, request: Request, response: Response, s: Db, st: State) -> dict[str, Any]:
        username = body.username.strip().lower()  # as sign-up stores it; a phone capitalizes by itself
        key = (client_address(request, st.settings.trust_proxy), username)
        if st.throttle.blocked(key):
            raise Problem(429, "too_many_attempts", "too many failed attempts; wait a minute")
        result = services.login(s, username, body.password, st.settings.session_hours)
        if result is None:
            st.throttle.fail(key)
            raise Problem(401, "wrong_credentials", "wrong username or password")
        st.throttle.clear(key)
        user, token = result
        set_session_cookie(response, token, st)
        return account_json(st, s, user)

    @app.post("/api/signup")
    def signup(body: SignupIn, request: Request, response: Response, s: Db, st: State) -> dict[str, Any]:
        if not st.settings.signup:
            raise Problem(404, "signup_closed", "accounts are opened by the admin here")
        if st.settings.legal and not body.consent:
            raise Problem(422, "consent", "an account is opened only with consent")
        key = (client_address(request, st.settings.trust_proxy), "signup")
        if st.throttle.blocked(key):
            raise Problem(429, "too_many_attempts", "too many new accounts from here; wait a minute")
        st.throttle.fail(key)  # every attempt counts: 5 a minute from one address
        code = st.settings.secret("signup_code")
        if code and not hmac.compare_digest(body.code.strip().encode(), code.encode()):
            raise Problem(403, "wrong_invite", "wrong invite code")
        try:
            user, token = services.signup(
                s, body.username, body.password, body.display_name, st.settings.session_hours
            )
        except services.InvalidError as e:  # the rules of each field were checked with the body
            raise Problem(422, "username_taken", str(e)) from e
        set_session_cookie(response, token, st)
        return account_json(st, s, user)

    @app.delete("/api/session")
    def logout(request: Request, response: Response, s: Db) -> dict[str, str]:
        token = request.cookies.get(COOKIE)
        if token:
            services.logout(s, token)
        response.delete_cookie(COOKIE)
        return {"status": "signed out"}

    @app.get("/api/me")
    def me(user: Me, s: Db, st: State) -> dict[str, Any]:
        return account_json(st, s, user)

    # ---- passwords (passwords.py) ----------------------------------------------------------------

    @app.post("/api/password", status_code=204)
    def change_password(body: PasswordIn, request: Request, user: Me, s: Db, st: State) -> Response:
        """Changes the signed-in account's password, and signs it out everywhere else."""
        key = (client_address(request, st.settings.trust_proxy), f"password of {user.id}")
        if st.throttle.blocked(key):
            raise Problem(429, "too_many_attempts", "too many failed attempts; wait a minute")
        try:
            passwords.change(s, user, body.current, body.new_password, request.cookies.get(COOKIE))
        except passwords.WrongPasswordError as e:
            st.throttle.fail(key)
            raise Problem(403, "wrong_password", str(e)) from e
        st.throttle.clear(key)
        return Response(status_code=204)

    @app.post("/api/account/delete", status_code=204)
    def delete_account(body: DeleteAccountIn, request: Request, user: Me, s: Db, st: State) -> Response:
        """Deletes the signed-in account with everything in it. There is no way back."""
        key = (client_address(request, st.settings.trust_proxy), f"password of {user.id}")
        if st.throttle.blocked(key):
            raise Problem(429, "too_many_attempts", "too many failed attempts; wait a minute")
        try:
            guarded(lambda: deletion.delete_account(s, user, body.password, st.now()))
        except passwords.WrongPasswordError as e:
            st.throttle.fail(key)
            raise Problem(403, "wrong_password", str(e)) from e
        st.throttle.clear(key)
        response = Response(status_code=204)
        response.delete_cookie(COOKIE)
        return response

    @app.post("/api/password/reset")
    def reset_password(
        body: PasswordResetIn, request: Request, response: Response, s: Db, st: State
    ) -> dict[str, Any]:
        """Chooses a new password with a link the admin issued, and signs in with it."""
        key = (client_address(request, st.settings.trust_proxy), "password reset")
        if st.throttle.blocked(key):
            raise Problem(429, "too_many_attempts", "too many attempts; wait a minute")
        st.throttle.fail(key)  # every attempt counts, as for sign-up
        try:
            user = passwords.use_link(s, body.token, body.new_password)
        except passwords.ResetLinkError as e:
            raise Problem(410, "reset_link", str(e)) from e
        set_session_cookie(response, services.open_session(s, user, st.settings.session_hours), st)
        return account_json(st, s, user)

    @app.get("/api/accounts")
    def accounts(user: Me, s: Db) -> list[dict[str, Any]]:
        """For the admin: who has an account here."""
        guarded(lambda: services.require_admin(user))
        return services.accounts(s)

    @app.post("/api/accounts/{username}/reset-link")
    def reset_link(username: str, user: Me, s: Db) -> dict[str, str]:
        """For the admin: a one-time link with which this account chooses a new password. Shown in
        this answer only. Not for the admin's own: changing that one takes the current password."""
        guarded(lambda: services.require_admin(user))
        account = guarded(lambda: services.account(s, username))
        try:
            token, expires = passwords.issue_link(s, account, by=user)
        except passwords.OwnLinkError as e:
            raise Problem(409, "own_reset_link", str(e)) from e
        return {"path": f"{passwords.RESET_PATH}#{token}", "expires_at": expires.isoformat()}

    # ---- announcements (admin) --------------------------------------------------------------------

    @app.post("/api/announcements", status_code=201)
    def announce(body: AnnouncementIn, user: Me, s: Db, st: State) -> dict[str, Any]:
        """The admin tells everyone in the app of a change, or of its closing. /api/status shows it."""
        guarded(lambda: services.require_admin(user))
        result: dict[str, Any] = guarded(
            lambda: announcements.announce(s, body.body, body.closes_on, today_of(st), st.now())
        )
        return result

    @app.delete("/api/announcements/{announcement_id}", status_code=204)
    def take_down(announcement_id: int, user: Me, s: Db, st: State) -> Response:
        guarded(lambda: services.require_admin(user))
        guarded(lambda: announcements.take_down(s, _id(announcement_id), st.now()))
        return Response(status_code=204)

    # ---- subscriptions --------------------------------------------------------------------------

    def free_plan(st: AppState, user: User) -> bool:
        return st.settings.billing and not billing.is_subscriber(user, st.now())

    @contextmanager
    def model_call(st: AppState, s: Session, user: User) -> Iterator[None]:
        """One call of the model for this account: refused if it may not make one now, counted against
        the free plan's quota before it is made (billing.reserve_call), and given back if it fails,
        whatever the failure."""
        reserved: tuple[int, date] | None = None
        if free_plan(st, user):
            today = today_of(st)
            try:
                billing.reserve_call(
                    s, user, today, st.settings.free_calls_per_day, st.settings.free_calls_per_month
                )
            except billing.QuotaExceededError as e:
                raise Problem(402, "quota", f"{e}; a subscription removes the limit") from e
            reserved = user.id, today
        try:
            if not st.limits.take(user.id):
                raise Problem(
                    429, "call_limit", "this account has reached its limit of model calls; try again later"
                )
            s.commit()  # nothing of the database is held while the model, or Sefaria before it, answers
            yield
        except BaseException:
            if reserved:
                billing.release_call(s, *reserved)
            raise

    def paddle_of(st: AppState) -> billing.Paddle:
        if not st.settings.billing or st.paddle is None:
            raise Problem(503, "payments", "payments are not set up on this server yet")
        return st.paddle

    @app.post("/api/billing/checkout")
    def checkout(user: Me, st: State) -> dict[str, str]:
        paddle = paddle_of(st)
        if billing.is_subscriber(user, st.now()):
            raise Problem(409, "already_subscribed", "this account already has a subscription")
        try:
            return {"url": paddle.checkout_url(user)}
        except billing.BillingError as e:
            raise Problem(502, "payments_down", str(e)) from e

    @app.get("/api/billing/client")
    def paddle_client(st: State) -> dict[str, Any]:
        """For the checkout page, which needs no sign-in: Paddle's client-side token is public."""
        if not st.settings.billing or not st.settings.paddle_client_token:
            raise Problem(503, "payments", "payments are not set up on this server yet")
        return {"token": st.settings.paddle_client_token, "sandbox": st.settings.paddle_sandbox}

    @app.post("/api/billing/portal")
    def portal(user: Me, st: State) -> dict[str, str]:
        paddle = paddle_of(st)
        try:
            return {"url": paddle.portal_url(user)}
        except billing.BillingError as e:
            raise Problem(502, "payments_down", str(e)) from e

    @app.post(WEBHOOK_PATH)
    async def paddle_webhook(request: Request) -> dict[str, str]:
        st = get_state(request)
        secret = st.settings.secret("paddle_webhook_secret")
        body = await request.body()
        if not secret or not billing.verify_signature(request.headers.get("Paddle-Signature"), body, secret):
            raise HTTPException(401, "bad signature")
        try:
            event = json.loads(body)
        except ValueError as e:
            raise HTTPException(400, "not JSON") from e

        def apply() -> str:
            with st.sessions() as s:
                return billing.apply_event(s, event)

        result = await run_in_threadpool(apply)
        log.info("paddle %s %s: %s", event.get("event_type"), event.get("event_id"), result)
        return {"status": result}

    @app.post("/api/accounts/{username}/plan")
    def grant(username: str, body: AccountPlanIn, user: Me, s: Db, st: State) -> dict[str, Any]:
        """The admin gives an account a plan by hand: a gift, a teacher, a test."""
        guarded(lambda: services.require_admin(user))
        account = guarded(lambda: services.account(s, username))
        billing.set_plan(s, account, body.plan, body.until)
        return account_json(st, s, account)

    # ---- asking ---------------------------------------------------------------------------------

    @app.post("/api/ask")
    def ask(body: AskIn, user: Me, s: Db, st: State) -> dict[str, Any]:
        """Asks Claude, once for each question: one sent again because the connection broke, before
        its answer came or while it was still being written, gets the answer the first one kept, and
        is not counted again. It is known by its `request_id`; a line to explain, by the line."""
        anchor = body.anchor_ref
        if anchor and anchor not in st.library.index.by_ref and anchor.partition(":")[0] not in st.shas:
            raise Problem(422, "not_in_library", "that passage is not in the library")
        line = anchor if body.mode == "explain" and body.conversation_id is None else None
        if not line and not body.request_id:
            return answer_to(st, s, user, body)
        s.commit()  # nothing of the database is held while waiting for the first one
        try:
            with st.asking.turn((user.id, line or body.request_id)):
                return (
                    services.answer_kept(s, user, body.request_id)
                    or services.kept_explanation(s, user, line)
                    or answer_to(st, s, user, body)
                )
        except services.BusyError as e:
            raise Problem(
                409, "still_answering", "this question is still being answered; try again in a moment"
            ) from e

    def answer_to(st: AppState, s: Session, user: User, body: AskIn) -> dict[str, Any]:
        reader = DafReader(st.sefaria, st.shas)  # a line of a daf the library does not hold
        try:
            with model_call(st, s, user):
                result: dict[str, Any] = guarded(
                    lambda: services.ask(
                        s,
                        st.bot,
                        user,
                        body.question,
                        body.conversation_id,
                        body.mode,
                        body.anchor_ref,
                        reader.passage,
                        reader.passage_in_context,
                        body.request_id,
                    )
                )
        except (SefariaError, DafError) as e:
            raise Problem(
                502, "sefaria", "Sefaria could not be reached to read that daf; try again later"
            ) from e
        except MissingRecordingError as e:
            if body.mode == "explain":
                raise Problem(
                    503, "no_model", "No API key is configured, so a line cannot be explained here."
                ) from e
            raise Problem(
                503,
                "samples_only",
                "No API key is configured and this question has no recorded answer. "
                "Try one of the sample questions, or set ANTHROPIC_API_KEY and CHAVRUTA_LLM_MODE=live.",
            ) from e
        return result

    @app.get("/api/conversations")
    def conversations(user: Me, s: Db) -> list[dict[str, Any]]:
        return services.conversations(s, user)

    @app.get("/api/conversations/{conversation_id}")
    def conversation(
        conversation_id: Annotated[int, Path(ge=1, le=2**31 - 1)], user: Me, s: Db
    ) -> dict[str, Any]:
        result: dict[str, Any] = guarded(lambda: services.conversation(s, user, conversation_id))
        return result

    @app.delete("/api/conversations/{conversation_id}", status_code=204)
    def delete_conversation(
        conversation_id: Annotated[int, Path(ge=1, le=2**31 - 1)], user: Me, s: Db
    ) -> Response:
        guarded(lambda: services.delete_conversation(s, user, conversation_id))
        return Response(status_code=204)

    # ---- texts ----------------------------------------------------------------------------------

    @app.get("/api/works")
    def works(s: Db, st: State) -> list[dict[str, Any]]:
        out = []
        for w in services.corpus_overview(s):
            if w["enabled"]:
                out.append(
                    {
                        "title": w["title"],
                        "he_title": w["he_title"],
                        "category": w["category"],
                        "sections": services.work_units(s, w["title"]),
                    }
                )
        return out

    @app.get("/api/shas")
    def shas(st: State) -> dict[str, Any]:
        """The 37 tractates of the Bavli and their amudim, and which of them the library holds."""
        held = [t.title for t in st.shas.tractates if f"{t.title} {t.amudim[0]}" in st.library.by_section]
        return {"tractates": st.shas.as_json(), "library": held}

    @app.get("/api/sugya")
    def sugya(
        ref: Annotated[str, Query(pattern=REF_PATTERN)], request: Request, viewer: Viewer, s: Db, st: State
    ) -> dict[str, Any]:
        """A section with its translation, the commentaries on each segment, the user's notes, the
        lines they have had explained (line -> conversation, to open without a new question) and the
        steps of its anatomy they keep as review cards. A daf of the Bavli the library does not hold
        is read from Sefaria ("source": "sefaria"): open versions only, the ones passed over listed in
        "skipped"."""
        ref = st.shas.normalize(ref) or ref
        with fetching(request, st, viewer, s):
            source, work, chunks, commentary, skipped = _daf_text(st, ref)
        segments: dict[str, dict[str, Any]] = {}
        for c in chunks:
            seg = segments.setdefault(c.ref, {"ref": c.ref, "texts": [], "commentary": []})
            seg["texts"].append(
                {"language": c.language, "text": c.text, "version": c.version, "license": c.license}
            )
        for c in commentary:
            base = f"{ref}:{c.ref.split(f' {ref}:', 1)[-1].split(':')[0]}"
            if base in segments:
                segments[base]["commentary"].append(
                    {
                        "ref": c.ref,
                        "work": c.work,
                        "language": c.language,
                        "text": c.text,
                        "license": c.license,
                    }
                )
        if ref in st.shas:
            previous, following = st.shas.neighbours(ref)
        else:
            units = services.work_units(s, work)
            i = units.index(ref) if ref in units else -1
            previous = units[i - 1] if i > 0 else None
            following = units[i + 1] if 0 <= i < len(units) - 1 else None
        return {
            "ref": ref,
            "work": work,
            "source": source,
            "segments": list(segments.values()),
            "notes": services.notes(s, viewer, ref) if viewer else [],
            "explained": services.explained_lines(s, viewer, ref) if viewer else {},
            "saved_steps": services.saved_steps(s, viewer, ref) if viewer else [],
            "previous": previous,
            "next": following,
            "attribution": _attribution([*chunks, *commentary]),
            "skipped": skipped,
        }

    # ---- the anatomy of an amud, written by the model -----------------------------------------------

    @app.get("/api/anatomy")
    def get_anatomy(
        ref: Annotated[str, Query(pattern=REF_PATTERN)], viewer: Viewer, s: Db, st: State
    ) -> dict[str, Any]:
        """The anatomy written for an amud, and whether a person checked it. Who checked it is told to
        an account, and what was reported in it to the admin."""
        row = services.stored_anatomy(s, st.shas.normalize(ref) or ref)
        if row is None:
            raise Problem(404, "no_anatomy", "no anatomy has been written for this amud")
        return services.anatomy_json(s, row, viewer)

    @app.post("/api/anatomy")
    def write_anatomy(body: AnatomyIn, user: Me, s: Db, st: State) -> dict[str, Any]:
        """Writes the anatomy of an amud of the Bavli with the model, once: an amud already written is
        returned as it is, to anyone. Writing one needs a subscription when billing is on, and counts
        against the account's limit of model calls."""
        ref = st.shas.normalize(body.ref)
        if ref is None:
            raise Problem(422, "not_in_library", "an anatomy is written for an amud of the Babylonian Talmud")
        row = services.stored_anatomy(s, ref)
        if row is None:
            if free_plan(st, user):
                raise Problem(402, "subscription", "writing a new anatomy needs a subscription")
            s.commit()
            _, _, chunks, commentary, _ = _daf_text(st, ref)
            try:
                with model_call(st, s, user):
                    written = anatomy.write(st.llm, anatomy.amud_of(ref, chunks, commentary))
            except MissingRecordingError as e:
                raise Problem(
                    503,
                    "no_model",
                    "No API key is configured, so a new anatomy cannot be written here. "
                    "Set ANTHROPIC_API_KEY and CHAVRUTA_LLM_MODE=live.",
                ) from e
            except anatomy.AnatomyError as e:
                log.warning("the anatomy of %s was not written: %.500s", ref, e)
                raise Problem(502, "anatomy_failed", f"The anatomy could not be written: {e}") from e
            except anthropic.APIError as e:
                raise problems.model_problem(e, "write the anatomy") from e
            row = services.store_anatomy(s, ref, written, user)
        return services.anatomy_json(s, row, user)

    @app.get("/api/anatomy/reports")
    def anatomy_reports(user: Me, s: Db) -> list[dict[str, Any]]:
        """The open reports of mistakes over all the amudim, for the admin."""
        return guarded(lambda: services.open_reports(s, user))  # type: ignore[no-any-return]

    @app.post("/api/anatomy/reports", status_code=201)
    def report_anatomy(body: ReportIn, user: Me, s: Db, st: State) -> dict[str, Any]:
        """A learner reports a mistake in a written anatomy."""
        ref = st.shas.normalize(body.ref) or body.ref
        return guarded(lambda: services.report_anatomy(s, user, ref, body.step, body.body))  # type: ignore[no-any-return]

    @app.post("/api/anatomy/reports/{report_id}/resolve", status_code=204)
    def resolve_report(report_id: int, user: Me, s: Db) -> Response:
        guarded(lambda: services.resolve_report(s, user, _id(report_id)))
        return Response(status_code=204)

    @app.post("/api/anatomy/review")
    def review_anatomy(body: AnatomyReviewIn, user: Me, s: Db, st: State) -> dict[str, Any]:
        """An admin marks a written anatomy reviewed (checked against the daf) or back to draft."""
        ref = st.shas.normalize(body.ref) or body.ref
        row = guarded(lambda: services.review_anatomy(s, user, ref, body.status))
        return services.anatomy_json(s, row, user)

    @app.put("/api/anatomy/steps")
    def correct_anatomy(body: CorrectionIn, user: Me, s: Db, st: State) -> dict[str, Any]:
        """An admin corrects the words of one step; the correction is logged and kept."""
        ref = st.shas.normalize(body.ref) or body.ref
        row = guarded(lambda: services.correct_anatomy(s, user, ref, body.step, body.field, body.value))
        return services.anatomy_json(s, row, user)

    @app.get("/api/links")
    def links(
        ref: Annotated[str, Query(pattern=REF_PATTERN)], request: Request, viewer: Viewer, s: Db, st: State
    ) -> dict[str, Any]:
        """Connections of a passage from Sefaria, grouped by category, marked when in the library. The
        passage is one the app can open: a section, or a line that is there. Sefaria is asked for it by
        the one name the app has for it, since each name is another file in the cache."""
        try:
            with fetching(request, st, viewer, s):
                place = _place_named(st, ref)
                if place is None:
                    raise Problem(404, "not_in_library", "that passage is not in the library")
                ref = place
                found = st.sefaria.links(ref)
        except SefariaError as e:
            raise Problem(502, "sefaria", "Sefaria could not be reached for links") from e
        groups: dict[str, list[dict[str, Any]]] = {}
        seen: set[str] = set()
        for link in found:
            if link.ref in seen:
                continue
            seen.add(link.ref)
            groups.setdefault(link.category or "Other", []).append(
                {
                    "ref": link.ref,
                    "anchor": link.anchor_ref,
                    "type": link.type,
                    "in_library": link.ref in st.library.index.by_ref
                    or link.ref.split(":")[0] in st.library.by_section,
                    "url": "https://www.sefaria.org/" + link.ref.replace(" ", "_").replace(":", "."),
                }
            )
        return {"ref": ref, "groups": groups, "total": len(seen)}

    @app.get("/api/words")
    def words(
        word: Annotated[str, Query(min_length=1, max_length=40)],
        ref: Annotated[str, Query(pattern=REF_PATTERN)],
        request: Request,
        viewer: Viewer,
        s: Db,
        st: State,
    ) -> dict[str, Any]:
        """A word of a passage in the open dictionaries Sefaria serves (Jastrow, BDB), with the
        lexicons whose license is not open listed as not shown. No model, so it is free. The passage
        has to be written exactly as the app names its lines: Sefaria is asked with it, and the answer
        is cached under it, so this is not a way to send Sefaria, or keep on disk, anything else; and a
        guest's word has to be one of its words, so there is an end to what guests can make it ask."""
        if ref not in st.library.index.by_ref and not st.shas.is_line(ref):
            raise Problem(422, "not_in_library", "a word is looked up in a passage of the library or a daf")
        try:
            with fetching(request, st, viewer, s):
                if viewer is None and not _stands_in(st, word, ref):
                    raise dictionary.WordError("that word is not in the passage")
                return dictionary.lookup(st.sefaria, word, ref)
        except dictionary.WordError as e:
            raise Problem(422, "not_a_word", str(e)) from e
        except SefariaError as e:
            raise Problem(502, "dictionary", "Sefaria could not be reached for the dictionary") from e

    # ---- notes ----------------------------------------------------------------------------------

    @app.get("/api/notes")
    def notes(
        user: Me, s: Db, ref: Annotated[str | None, Query(pattern=REF_PATTERN)] = None
    ) -> list[dict[str, Any]]:
        return services.notes(s, user, ref)

    @app.post("/api/notes", status_code=201)
    def add_note(body: NewNoteIn, user: Me, s: Db) -> dict[str, Any]:
        result: dict[str, Any] = guarded(
            lambda: services.add_note(s, user, body.ref, body.body, body.request_id)
        )
        return result

    @app.put("/api/notes/{note_id}")
    def edit_note(note_id: int, body: NoteIn, user: Me, s: Db) -> dict[str, Any]:
        result: dict[str, Any] = guarded(lambda: services.edit_note(s, user, _id(note_id), body.body))
        return result

    @app.delete("/api/notes/{note_id}", status_code=204)
    def remove_note(note_id: int, user: Me, s: Db) -> Response:
        guarded(lambda: services.delete_note(s, user, _id(note_id)))
        return Response(status_code=204)

    # ---- cards ----------------------------------------------------------------------------------

    @app.get("/api/cards")
    def cards(user: Me, s: Db, st: State, due: bool = False) -> list[dict[str, Any]]:
        return services.cards(s, user, st.now().astimezone(st.tz).date(), due)

    @app.post("/api/cards", status_code=201)
    def add_card(body: CardIn, user: Me, s: Db, st: State) -> dict[str, Any]:
        held = body.ref in st.library.index.by_ref or body.ref in st.library.by_section
        if not held and body.ref.partition(":")[0] not in st.shas:  # a daf read from Sefaria
            raise Problem(422, "not_in_library", "that passage is not in the library")
        result: dict[str, Any] = guarded(
            lambda: services.add_card(s, user, body.ref, body.front, body.back, body.origin, body.step)
        )
        return result

    @app.post("/api/cards/suggest")
    def suggest(body: ProgressIn, user: Me, s: Db, st: State) -> list[dict[str, str]]:
        reader = DafReader(st.sefaria, st.shas)
        try:
            with model_call(st, s, user):
                result: list[dict[str, str]] = guarded(
                    lambda: services.suggest_cards(st.llm, st.library, body.unit, reader.passage)
                )
        except (SefariaError, DafError) as e:
            raise Problem(
                502, "sefaria", "Sefaria could not be reached to read that daf; try again later"
            ) from e
        except MissingRecordingError as e:
            raise Problem(503, "no_model", "No API key is configured, so cards cannot be suggested.") from e
        return result

    @app.post("/api/cards/{card_id}/review")
    def review(card_id: int, body: ReviewIn, user: Me, s: Db, st: State) -> dict[str, Any]:
        today = st.now().astimezone(st.tz).date()
        result: dict[str, Any] = guarded(
            lambda: services.review_card(s, user, _id(card_id), body.grade, today)
        )
        return result

    @app.delete("/api/cards/{card_id}", status_code=204)
    def remove_card(card_id: int, user: Me, s: Db) -> Response:
        guarded(lambda: services.delete_card(s, user, _id(card_id)))
        return Response(status_code=204)

    # ---- study plans ----------------------------------------------------------------------------

    def daf_of(day: date) -> str | None:
        try:
            for item in state.sefaria.calendars(day.isoformat()):
                title = item.get("title") or {}
                if isinstance(title, dict) and title.get("en") == "Daf Yomi":
                    ref = item.get("ref")
                    return str(ref) if ref else None
        except SefariaError:
            return None
        return None

    @app.get("/api/daf-yomi")
    def daf_yomi(
        request: Request, viewer: Viewer, s: Db, st: State, day: date | None = None
    ) -> dict[str, Any]:
        today = st.now().astimezone(st.tz).date()
        d = day or today
        if abs((d - today).days) > 400:  # each date is a cached Sefaria request: keep it bounded
            raise Problem(422, "invalid", "choose a date within about a year of today")
        with fetching(request, st, viewer, s):
            ref = daf_of(d)
        # The calendar names a whole daf ("Arakhin 14"): it opens on its first amud, in the app.
        opens = st.shas.normalize(ref) if ref else None
        return {
            "date": d.isoformat(),
            "ref": ref,
            "in_library": bool(opens and opens in st.library.by_section),
            "open": opens,
            "url": "https://www.sefaria.org/" + ref.replace(" ", "_") if ref else None,
        }

    @app.get("/api/plans")
    def plans(user: Me, s: Db) -> list[dict[str, Any]]:
        return services.plans(s, user)

    @app.post("/api/plans", status_code=201)
    def add_plan(body: PlanIn, user: Me, s: Db, st: State) -> dict[str, Any]:
        start = body.start_date or st.now().astimezone(st.tz).date()
        result: dict[str, Any] = guarded(
            lambda: services.create_plan(s, user, body.kind, body.work_title, body.per_day, start)
        )
        return result

    @app.get("/api/plans/{plan_id}/today")
    def plan_today(plan_id: int, user: Me, s: Db, st: State) -> dict[str, Any]:
        today = st.now().astimezone(st.tz).date()
        result: dict[str, Any] = guarded(lambda: services.plan_today(s, user, _id(plan_id), today, daf_of))
        return result

    @app.post("/api/plans/{plan_id}/progress", status_code=204)
    def progress(plan_id: int, body: ProgressIn, user: Me, s: Db, st: State) -> Response:
        today = st.now().astimezone(st.tz).date()
        guarded(lambda: services.mark_done(s, user, _id(plan_id), body.unit, daf_of, today))
        return Response(status_code=204)

    @app.delete("/api/plans/{plan_id}", status_code=204)
    def remove_plan(plan_id: int, user: Me, s: Db) -> Response:
        guarded(lambda: services.delete_plan(s, user, _id(plan_id)))
        return Response(status_code=204)

    # ---- corpus management (admin) --------------------------------------------------------------

    @app.get("/api/corpus")
    def corpus(user: Me, s: Db, st: State) -> dict[str, Any]:
        guarded(lambda: services.require_admin(user))
        return {
            "works": services.corpus_overview(s),
            "library": st.library.stats(),
            "strictness": st.bot.settings.strictness.value,
            "relevance_threshold": st.bot.settings.relevance_threshold,
            "llm_mode": st.settings.llm_mode.value,
        }

    @app.post("/api/corpus/works/{work_id}/enabled")
    def enable(work_id: int, body: EnabledIn, user: Me, s: Db, st: State) -> dict[str, Any]:
        guarded(lambda: services.require_admin(user))
        guarded(lambda: services.set_enabled(s, _id(work_id), body.enabled))
        with st.lock:
            st.library.reload()
            st.bot.retriever, st.bot.index = st.library.retriever, st.library.index
        return {"enabled": body.enabled, "library": st.library.stats()}

    @app.post("/api/corpus/strictness")
    def strictness(body: StrictnessIn, user: Me, st: State) -> dict[str, str]:
        guarded(lambda: services.require_admin(user))
        st.bot.settings = replace(st.bot.settings, strictness=Strictness(body.strictness))
        services.save_strictness(st.settings, body.strictness)
        return {"strictness": body.strictness}

    return app


def client_address(request: Request, trust_proxy: bool) -> str:
    """The browser's address. X-Forwarded-For is used only when configured behind the bundled nginx,
    which overwrites it with the connecting address; otherwise anyone could rotate it."""
    direct = request.client.host if request.client else "?"
    if not trust_proxy:
        return direct
    return request.headers.get("x-forwarded-for", "").split(",")[0].strip() or direct


def _id(value: int) -> int:
    if not 1 <= value <= 2**31 - 1:
        raise Problem(404, "not_found", "not found")
    return value


def _user(u: User) -> dict[str, Any]:
    return {"id": u.id, "username": u.username, "display_name": u.display_name, "role": Role(u.role).value}


def today_of(st: AppState) -> date:
    return st.now().astimezone(st.tz).date()


def account_json(st: AppState, s: Session, u: User) -> dict[str, Any]:
    """The account, with its plan: `usage` is the free plan's quota, null for a subscriber or when
    billing is off."""
    subscriber = billing.is_subscriber(u, st.now())
    free = st.settings.billing and not subscriber
    return {
        **_user(u),
        "plan": Tier.PRO.value if subscriber and st.settings.billing else Tier(u.plan).value,
        "plan_until": u.plan_until.isoformat() if u.plan_until else None,
        "subscriber": subscriber or not st.settings.billing,
        "can_manage": bool(u.billing_customer_id),
        "usage": billing.usage(
            s, u, today_of(st), st.settings.free_calls_per_day, st.settings.free_calls_per_month
        ).json()
        if free
        else None,
    }


def set_session_cookie(response: Response, token: str, st: AppState) -> None:
    response.set_cookie(
        COOKIE,
        token,
        max_age=st.settings.session_hours * 3600,
        httponly=True,
        samesite="strict",
        secure=st.settings.secure_cookies,
    )


def _passage(st: AppState, ref: str) -> list[Chunk]:
    """A line, or a comment on one: of the library, or of a daf read from Sefaria; [] if there is none."""
    held = st.library.index.by_ref.get(ref, [])
    section = ref.partition(":")[0].removeprefix("Rashi on ").removeprefix("Tosafot on ")
    if held or section in st.library.by_section or not st.shas.is_line(ref):
        return list(held)
    daf = DafReader(st.sefaria, st.shas).read(section)
    return [c for c in (*daf.chunks, *daf.commentary) if c.ref == ref]


def _place_named(st: AppState, ref: str) -> str | None:
    """The one name the app has for a place it can open, a section or a line that is there; else None."""
    ref = " ".join(ref.split())
    if ref in st.library.by_section or ref in st.library.index.by_ref:
        return ref
    return st.shas.normalize(ref) or (ref if _passage(st, ref) else None)


def _stands_in(st: AppState, word: str, ref: str) -> bool:
    return any(dictionary.stands_in(word, c.text) for c in _passage(st, ref))


def _daf_text(st: AppState, ref: str) -> tuple[str, str, list[Chunk], list[Chunk], list[dict[str, str]]]:
    """A section's text and its Rashi and Tosafot: from the library, or, for a daf of the Bavli it
    does not hold, read from Sefaria in open versions (the ones passed over listed with their
    license). Raises the HTTP error the sugya view shows."""
    chunks = st.library.section(ref)
    skipped: list[dict[str, str]] = []
    if chunks:
        source, work = "library", chunks[0].work
        chunks = sorted(chunks, key=lambda c: c.position)
        commentary = [c for name in ("Rashi on", "Tosafot on") for c in st.library.section(f"{name} {ref}")]
    elif ref in st.shas:
        try:
            daf = DafReader(st.sefaria, st.shas).read(ref)
        except DafError as e:
            raise Problem(404, "no_open_text", str(e)) from e
        except SefariaError as e:
            raise Problem(
                502, "sefaria", "Sefaria could not be reached to read this daf; try again later"
            ) from e
        source, work = "sefaria", daf.tractate.title
        chunks = sorted(daf.chunks, key=lambda c: (_place(c.ref, ref), c.language != "he"))
        commentary = sorted(
            daf.commentary,
            key=lambda c: (not c.work.startswith("Rashi"), _place(c.ref, ref), c.language != "he"),
        )
        passed_over = {(x.version, x.license): x for x in daf.skipped}.values()
        skipped = [{"version": x.version, "license": x.license, "language": x.language} for x in passed_over]
    else:
        raise Problem(404, "not_in_library", "that section is not in the library")
    return source, work, chunks, commentary, skipped


def _place(ref: str, daf: str) -> tuple[int, ...]:
    """Where a line or a comment falls on a daf: "Shabbat 21b:5" -> (5,), "Rashi on Shabbat 21b:5:2"
    -> (5, 2), so they sort as on the page."""
    tail = ref.rsplit(f"{daf}:", 1)[-1]
    return tuple(int(n) for n in tail.split(":") if n.isdigit())


def _attribution(chunks: list[Any]) -> list[dict[str, str]]:
    seen: dict[tuple[str, str], dict[str, str]] = {}
    for c in chunks:
        seen.setdefault(
            (c.language, c.version), {"language": c.language, "version": c.version, "license": c.license}
        )
    return list(seen.values())
