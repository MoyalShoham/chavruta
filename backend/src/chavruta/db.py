"""Database schema (PostgreSQL with pgvector)."""

from __future__ import annotations

from datetime import UTC, date, datetime
from enum import StrEnum
from typing import Any, ClassVar

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    create_engine,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from chavruta.embeddings import EMBEDDING_DIM


def now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    type_annotation_map: ClassVar[dict[Any, Any]] = {
        dict[str, Any]: JSON().with_variant(JSONB(), "postgresql")
    }


class Role(StrEnum):
    LEARNER = "LEARNER"
    ADMIN = "ADMIN"


class Tier(StrEnum):
    FREE = "free"
    PRO = "pro"


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(60), unique=True)
    display_name: Mapped[str] = mapped_column(String(120))
    role: Mapped[Role] = mapped_column(String(10))
    password_hash: Mapped[str] = mapped_column(String(200))
    #: For the two built-in accounts, the password last read from the configuration: a password
    #: changed in the app is replaced only when the configured one changes (services.ensure_users).
    configured_hash: Mapped[str | None] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    #: The last time a session was opened: by password, by signing up or by a reset link (retention.py).
    last_sign_in_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now, server_default=func.now()
    )
    #: free | pro. A pro plan with plan_until in the past is free again (billing.py).
    plan: Mapped[str] = mapped_column(String(10), default=Tier.FREE.value, server_default=Tier.FREE.value)
    plan_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    #: The payment provider's customer and subscription, and the time of the last event applied,
    #: so an event that arrives late does not undo a newer one.
    billing_customer_id: Mapped[str | None] = mapped_column(String(80), index=True)
    billing_subscription_id: Mapped[str | None] = mapped_column(String(80), index=True)
    billing_event_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AiUsage(Base):
    """Model calls an account made on a day (in the app's time zone): the free plan's quota, kept in
    the database so a restart does not reset it."""

    __tablename__ = "ai_usage"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    calls: Mapped[int] = mapped_column(Integer, default=0)


class ModelSpend(Base):
    """What the model cost on a day, in millionths of a dollar, over all accounts: the monthly
    budget (budget.py)."""

    __tablename__ = "model_spend"
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    micro_usd: Mapped[int] = mapped_column(BigInteger, default=0)


class LoginSession(Base):
    """Server-side sessions: the cookie holds a random token, the table holds its hash, so a
    logout revokes it and a database leak does not leak live tokens."""

    __tablename__ = "login_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PasswordReset(Base):
    """A one-time link to choose a new password (passwords.py). Like a session, it is known here only
    by the hash of its token."""

    __tablename__ = "password_resets"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Work(Base):
    __tablename__ = "works"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200), unique=True)
    he_title: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(40))
    base_title: Mapped[str | None] = mapped_column(String(200))
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Version(Base):
    """Every version considered for a work, kept or not: the license decides, and is shown."""

    __tablename__ = "versions"
    __table_args__ = (UniqueConstraint("work_id", "language", "title"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    work_id: Mapped[int] = mapped_column(ForeignKey("works.id", ondelete="CASCADE"))
    language: Mapped[str] = mapped_column(String(5))
    title: Mapped[str] = mapped_column(String(300))
    license: Mapped[str] = mapped_column(String(100))
    source_url: Mapped[str | None] = mapped_column(String(500))
    included: Mapped[bool] = mapped_column(Boolean)
    reason: Mapped[str | None] = mapped_column(String(300))


class ChunkRow(Base):
    __tablename__ = "chunks"
    __table_args__ = (
        UniqueConstraint("version_id", "ref"),
        Index("ix_chunks_ref", "ref"),
        Index(
            "ix_chunks_embedding",
            "embedding",
            postgresql_using="hnsw",
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    work_id: Mapped[int] = mapped_column(ForeignKey("works.id", ondelete="CASCADE"))
    version_id: Mapped[int] = mapped_column(ForeignKey("versions.id", ondelete="CASCADE"))
    ref: Mapped[str] = mapped_column(String(200))
    section_ref: Mapped[str] = mapped_column(String(200))
    language: Mapped[str] = mapped_column(String(5))
    position: Mapped[int] = mapped_column(Integer)
    text: Mapped[str] = mapped_column(Text)
    embedding: Mapped[Any] = mapped_column(Vector(EMBEDDING_DIM), nullable=True)
    embedding_model: Mapped[str | None] = mapped_column(String(100))


class Note(Base):
    __tablename__ = "notes"
    # the same request sent again writes nothing again; notes with no request are not equal to each other
    __table_args__ = (UniqueConstraint("user_id", "request_id", name="uq_notes_user_id_request_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    ref: Mapped[str] = mapped_column(String(200), index=True)
    body: Mapped[str] = mapped_column(Text)
    # the app's own name for the request that wrote it (services.add_note)
    request_id: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Card(Base):
    __tablename__ = "cards"
    __table_args__ = (
        CheckConstraint("ease >= 1.3"),
        CheckConstraint("length(front) > 0 AND length(back) > 0"),
        # a step of an anatomy is saved once; cards with no step are not equal to each other
        UniqueConstraint("user_id", "ref", "step", name="uq_cards_user_id_ref_step"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    ref: Mapped[str] = mapped_column(String(200))
    front: Mapped[str] = mapped_column(Text)
    back: Mapped[str] = mapped_column(Text)
    ease: Mapped[float] = mapped_column(Float, default=2.5)
    interval: Mapped[int] = mapped_column(Integer, default=0)
    repetitions: Mapped[int] = mapped_column(Integer, default=0)
    lapses: Mapped[int] = mapped_column(Integer, default=0)
    due: Mapped[date | None] = mapped_column(Date)
    origin: Mapped[str] = mapped_column(String(20), default="manual")  # manual | suggested | anatomy
    # the step of the amud's anatomy it was made from, counted from 0; `ref` is then the step's line
    step: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Review(Base):
    __tablename__ = "reviews"
    id: Mapped[int] = mapped_column(primary_key=True)
    card_id: Mapped[int] = mapped_column(ForeignKey("cards.id", ondelete="CASCADE"))
    grade: Mapped[int] = mapped_column(Integer)
    reviewed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Plan(Base):
    __tablename__ = "plans"
    __table_args__ = (CheckConstraint("per_day BETWEEN 1 AND 50"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(20))  # daf_yomi | work
    title: Mapped[str] = mapped_column(String(200))
    work_title: Mapped[str | None] = mapped_column(String(200))
    per_day: Mapped[int] = mapped_column(Integer, default=1)
    start_date: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class PlanProgress(Base):
    __tablename__ = "plan_progress"
    __table_args__ = (UniqueConstraint("plan_id", "unit"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    plan_id: Mapped[int] = mapped_column(ForeignKey("plans.id", ondelete="CASCADE"))
    unit: Mapped[str] = mapped_column(String(200))
    done_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Conversation(Base):
    __tablename__ = "conversations"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    mode: Mapped[str] = mapped_column(String(20))  # ask | chavruta
    anchor_ref: Mapped[str | None] = mapped_column(String(200))
    title: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Message(Base):
    __tablename__ = "messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"), index=True
    )
    role: Mapped[str] = mapped_column(String(10))  # user | assistant
    text: Mapped[str] = mapped_column(Text)
    payload: Mapped[dict[str, Any]] = mapped_column(default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class AnatomyRow(Base):
    """The anatomy of an amud as the model wrote it and the checks passed it (anatomy.py): one per
    amud and prompt version, shared by every user."""

    __tablename__ = "anatomies"
    __table_args__ = (UniqueConstraint("ref", "prompt_version"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    ref: Mapped[str] = mapped_column(String(200), index=True)
    prompt_version: Mapped[int] = mapped_column(Integer)
    model: Mapped[str] = mapped_column(String(60))
    data: Mapped[dict[str, Any]] = mapped_column()
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    # a draft until an admin checks it against the daf; one that a person checked or corrected is kept
    # when a new prompt version comes, never replaced by the model. Who checked it last, and when, stay
    # when it is sent back to draft: that a person worked on it is what keeps it
    status: Mapped[str] = mapped_column(String(20), default="draft", server_default="draft")
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # each correction: step, field, before, after, by (user id), at (ISO time)
    corrections: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"), default=list, server_default="[]"
    )


class AnatomyReport(Base):
    """A learner's report of a mistake in a written anatomy, for an admin to check."""

    __tablename__ = "anatomy_reports"
    id: Mapped[int] = mapped_column(primary_key=True)
    anatomy_id: Mapped[int] = mapped_column(ForeignKey("anatomies.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    step: Mapped[int | None] = mapped_column(Integer)
    body: Mapped[str] = mapped_column(Text)
    resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Announcement(Base):
    """What the admin told everyone inside the app, and until when (announcements.py)."""

    __tablename__ = "announcements"
    id: Mapped[int] = mapped_column(primary_key=True)
    body: Mapped[str] = mapped_column(Text)
    # the day the app closes, when that is what it announces
    closes_on: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


def make_engine(url: str) -> Engine:
    return create_engine(url, pool_pre_ping=True, pool_size=10, max_overflow=10)


def make_sessions(engine: Engine) -> sessionmaker[Any]:
    return sessionmaker(engine, expire_on_commit=False)
