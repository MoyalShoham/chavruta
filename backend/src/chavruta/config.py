"""Settings from the environment (prefix CHAVRUTA_). Passwords have no defaults: the app refuses to
start without real ones, instead of running with a known one. Sessions are random server-side
tokens, so there is no signing secret to configure."""

from __future__ import annotations

from datetime import date
from pathlib import Path
from urllib.parse import urlparse

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from chavruta.llm import Mode
from chavruta.scope import Strictness

BACKEND = Path(__file__).resolve().parents[2]
#: The .env next to docker-compose.yml, at the root of the repository.
ENV_FILE = BACKEND.parent / ".env"
_PLACEHOLDERS = {"change-me", "changeme", "secret", "password", "replace-me"}


def read_secret(value: str | None, file: str | None) -> str | None:
    """A secret from VAR or VAR_FILE (Docker secrets, or the generated-secrets volume)."""
    if file:
        return Path(file).read_text(encoding="utf-8").strip()
    return value


def load_env_file(path: Path = ENV_FILE) -> bool:
    """Outside Docker, read the repository's .env into the environment, so the same file serves
    both ways of running. A variable that is already set wins: what the shell exports, or what
    Docker Compose passes, is never overwritten. Returns whether a file was read."""
    from dotenv import load_dotenv

    return path.is_file() and load_dotenv(path, override=False)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CHAVRUTA_", env_file=None, extra="ignore")

    database_url: str = "postgresql+psycopg://chavruta@localhost:5432/chavruta"
    #: Password for database_url, from a file (the generated-secrets volume); inserted into the URL.
    db_password_file: str | None = None
    data_dir: Path = BACKEND / "data"
    recordings_dir: Path = BACKEND / "eval" / "recordings" / "llm"
    llm_mode: Mode = Mode.REPLAY
    #: How much of the disk the answers of Sefaria may take, in MB. Past it, the ones that were not read
    #: for the longest time are removed, and read from Sefaria again when they are asked for (cache.py).
    sefaria_cache_mb: int = Field(default=2048, ge=50)
    strictness: Strictness = Strictness.BALANCED
    relevance_threshold: float = 0.05
    #: Candidates the reranker scores per question: 20, chosen on dev (recall@10 71% against 74% at
    #: 50, for 40% of the compute). The reranker cannot be turned off, because the relevance
    #: threshold is defined on its scores.
    rerank_top: int = 20
    #: Look up texts outside the library on Sefaria for a question the library cannot answer
    #: (lookup.py). Off, the app answers from the library only, as the main evaluation measures.
    sefaria_lookup: bool = True
    #: Model calls (ask, card suggestions) per account: a spend limit.
    llm_calls_per_hour: int = 60
    llm_calls_per_day: int = 300
    #: US dollars a month for the model, over all accounts together (budget.py). None: no such cap.
    model_budget_per_month: float | None = Field(default=None, ge=0)
    #: Subscriptions (billing.py). Off, as when you run it for yourself, every account may use the
    #: model up to the spend limit above. On, an account without a subscription can read every daf
    #: and open every anatomy already written, and has a small quota of model calls: questions and
    #: card suggestions. Writing a new anatomy needs a subscription.
    billing: bool = False
    free_calls_per_day: int = 3
    free_calls_per_month: int = 20
    #: Anyone may open an account (a free one, when billing is on).
    signup: bool = False
    #: With signup on: only someone who has this code may open an account. Unset, anyone may.
    signup_code: str | None = None
    signup_code_file: str | None = None
    #: The pilot's privacy policy and terms of use (frontend/src/legal.ts), and what they promise: links
    #: to them on every page, consent when signing up, and an account that nobody signed in to for 12
    #: months is deleted (deletion.py). Off by default: they are written in the name of whoever runs the
    #: pilot, and nothing is deleted from a server that did not say it would be.
    legal: bool = False
    #: What the two texts leave to be filled in on the server. They are shown on a public page, but do
    #: not belong in a public repository.
    legal_updated: date | None = None
    legal_business_number: str | None = None
    legal_postal_address: str | None = None
    legal_hosting: str | None = None
    #: Reading without an account (guests.py): a daf with Rashi and Tosafot, its words in the dictionary,
    #: its connections, the Daf Yomi and every anatomy already written. Anything that calls the model,
    #: writes or is personal still needs one. Off, nothing opens before signing in.
    guest_reading: bool = True
    #: Paddle Billing, the payment provider: it is a merchant of record that pays out to Israel.
    #: Without these, the subscribe button says that payments are not set up yet.
    paddle_api_key: str | None = None
    paddle_api_key_file: str | None = None
    paddle_webhook_secret: str | None = None
    paddle_webhook_secret_file: str | None = None
    paddle_price_id: str | None = None
    #: Paddle.js on the checkout page (frontend/public/pay.html): a client-side token, public by design.
    paddle_client_token: str | None = None
    paddle_sandbox: bool = True
    #: Read the client address from X-Forwarded-For. Only behind the bundled nginx, which sets it.
    trust_proxy: bool = False
    session_hours: int = 12
    secure_cookies: bool = False
    api_docs: bool = False
    # Shabbat closing: Hebcal location; "auto" follows Hebcal, "closed" forces the closed screen
    # (for demos and tests). There is deliberately no "always open" setting.
    geonameid: int = 281184
    israel: bool = True
    timezone: str = "Asia/Jerusalem"
    closing: str = "auto"

    learner_password: str | None = None
    learner_password_file: str | None = None
    admin_password: str | None = None
    admin_password_file: str | None = None

    @field_validator("closing")
    @classmethod
    def _closing(cls, v: str) -> str:
        if v not in ("auto", "closed"):
            raise ValueError("closing must be auto or closed")
        return v

    def dsn(self) -> str:
        if not self.db_password_file:
            return self.database_url
        from urllib.parse import quote

        password = quote(Path(self.db_password_file).read_text(encoding="utf-8").strip(), safe="")
        scheme, rest = self.database_url.split("://", 1)
        user, host = rest.split("@", 1)
        return f"{scheme}://{user.split(':')[0]}:{password}@{host}"

    @property
    def db_host(self) -> str:
        return urlparse(self.database_url.replace("+psycopg", "")).hostname or "localhost"

    def secret(self, name: str) -> str | None:
        """A secret setting from CHAVRUTA_<NAME> or CHAVRUTA_<NAME>_FILE; None when unset."""
        return read_secret(getattr(self, name), getattr(self, f"{name}_file")) or None

    def password(self, role: str) -> str:
        value = read_secret(getattr(self, f"{role}_password"), getattr(self, f"{role}_password_file"))
        if not value or len(value) < 10 or value.lower() in _PLACEHOLDERS:
            raise RuntimeError(f"CHAVRUTA_{role.upper()}_PASSWORD (or _FILE) must be set (10+ characters)")
        return value
