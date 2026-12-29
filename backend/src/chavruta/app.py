"""The ASGI app: `uvicorn --factory chavruta.app:make`."""

from __future__ import annotations

import threading
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import FastAPI

from chavruta import deletion
from chavruta.answer import Chavruta, ReplayIndex
from chavruta.answer import Settings as AnswerSettings
from chavruta.api import AppState, create_app
from chavruta.billing import Paddle
from chavruta.budget import BudgetLLM
from chavruta.config import Settings, load_env_file
from chavruta.db import make_engine, make_sessions
from chavruta.embeddings import CHOSEN_MODEL, MODELS, CrossEncoderReranker, SentenceEmbedder
from chavruta.hebcal import Schedule
from chavruta.library import Library, check_embeddings
from chavruta.llm import LLM, AnthropicLLM, Mode, RecordingLLM
from chavruta.lookup import SefariaLookup
from chavruta.net import http_client, install_socket_guard
from chavruta.sefaria import SefariaClient
from chavruta.services import CallLimit, Throttle, ensure_users, load_strictness

#: Someone waits for whatever the app asks Sefaria, and a thread of the server waits with them.
SEFARIA_TIMEOUT, SEFARIA_CONNECT = 15.0, 5.0


def sefaria_client(settings: Settings) -> SefariaClient:
    return SefariaClient(
        cache_dir=settings.data_dir / "sefaria-cache",
        client=http_client(SEFARIA_TIMEOUT, SEFARIA_CONNECT),
        min_interval=0.1,
        max_cache_bytes=settings.sefaria_cache_mb * 1_000_000,
    )


def make() -> FastAPI:
    load_env_file()
    settings = Settings()
    install_socket_guard(extra_hosts=[settings.db_host])
    sessions = make_sessions(make_engine(settings.dsn()))
    check_embeddings(sessions)
    with sessions() as s:
        ensure_users(s, settings.password("learner"), settings.password("admin"))
    embedder = SentenceEmbedder(MODELS[CHOSEN_MODEL])
    reranker = CrossEncoderReranker()
    library = Library(sessions, embedder, reranker, settings.rerank_top)
    tz = ZoneInfo(settings.timezone)
    live: LLM | None = AnthropicLLM() if settings.llm_mode != Mode.REPLAY else None
    if live is not None and settings.model_budget_per_month is not None:
        live = BudgetLLM(live, sessions, settings.model_budget_per_month, lambda: datetime.now(tz).date())
    llm = RecordingLLM(settings.recordings_dir, settings.llm_mode, live)
    sefaria = sefaria_client(settings)
    bot = Chavruta(
        library.retriever,
        library.index,
        llm,
        AnswerSettings(
            strictness=load_strictness(settings) or settings.strictness,
            relevance_threshold=settings.relevance_threshold,
        ),
        ReplayIndex.load(settings.recordings_dir) if settings.llm_mode == Mode.REPLAY else None,
        SefariaLookup(sefaria, llm) if settings.sefaria_lookup else None,
    )
    paddle_key = settings.secret("paddle_api_key")
    paddle = (
        Paddle(paddle_key, settings.paddle_price_id, settings.paddle_sandbox)
        if settings.billing and paddle_key and settings.paddle_price_id
        else None
    )
    state = AppState(
        settings=settings,
        sessions=sessions,
        library=library,
        llm=llm,
        bot=bot,
        schedule=Schedule(
            settings.geonameid,
            settings.israel,
            settings.timezone,
            cache_file=settings.data_dir / "hebcal-schedule.json",
        ),
        sefaria=sefaria,
        tz=tz,
        throttle=Throttle(),
        limits=CallLimit(settings.llm_calls_per_hour, settings.llm_calls_per_day),
        now=lambda: datetime.now(tz),
        lock=threading.Lock(),
        paddle=paddle,
    )
    if settings.legal:
        deletion.start(sessions)
    return create_app(state)
