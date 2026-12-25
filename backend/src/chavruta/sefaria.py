"""Sefaria API client: texts by version, licenses, links, search, calendars.

Only openly licensed versions are ever stored: the license comes from the API for each version and
is kept on every chunk so attribution can be shown. Responses are cached on disk so a re-index does
not refetch unchanged sections.
"""

from __future__ import annotations

import json
import threading
import time
import urllib.parse
from collections.abc import Callable
from contextvars import ContextVar
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx2 as httpx

from chavruta.cache import MISS, DiskCache
from chavruta.net import http_client

BASE = "https://www.sefaria.org/api"
OPEN_LICENSES = frozenset({"Public Domain", "CC0", "CC-BY", "CC-BY-SA"})
#: The connections of a whole amud arrive with far more about each than is kept (_trim_anchors).
LINKS_MAX_BYTES = 10_000_000

#: Called before each request that is really sent, never for one the cache answers. It may raise to
#: stop the request: the limit on what guests make this server fetch (guests.py).
before_request: ContextVar[Callable[[], None] | None] = ContextVar("before_request", default=None)


class SefariaError(RuntimeError):
    pass


def is_open(license_name: str | None) -> bool:
    return (license_name or "").strip() in OPEN_LICENSES


@dataclass(frozen=True)
class VersionText:
    language: str  # "he" or "en"
    title: str
    license: str
    text: Any  # nested lists of strings, depth = number of section levels below the requested ref
    source: str | None = None


@dataclass(frozen=True)
class Section:
    ref: str
    he_ref: str
    next_ref: str | None
    section_names: list[str]
    versions: list[VersionText] = field(default_factory=list)


@dataclass(frozen=True)
class Link:
    anchor_ref: str
    ref: str
    category: str
    type: str


class SefariaClient:
    def __init__(
        self,
        cache_dir: Path | None = None,
        client: httpx.Client | None = None,
        min_interval: float = 0.25,
        offline: bool = False,
        max_bytes: int = 1_500_000,
        max_cache_bytes: int | None = None,
    ) -> None:
        """`offline`: lookups answer only from the cache (recorded responses); a miss is an error.
        `max_bytes`: a lookup response larger than this (a whole tractate, say) is refused.
        `max_cache_bytes`: how much the cache may take (cache.py). The app sets it. Recordings have no
        limit, because an answer missing from them is an evaluation that cannot be replayed."""
        self.cache = DiskCache(cache_dir, max_cache_bytes) if cache_dir is not None else None
        self.client = client or http_client()
        self.min_interval = min_interval
        self.offline = offline
        self.max_bytes = max_bytes
        self.requests = 0  # requests actually sent
        self._last = 0.0
        self._lock = threading.Lock()

    def _get(self, path: str, params: list[tuple[str, str]] | None = None) -> Any:
        query = urllib.parse.urlencode(params or [])
        url = f"{BASE}/{path}" + (f"?{query}" if query else "")
        if self.cache is not None and (cached := self.cache.read(url)) is not MISS:
            return cached
        for attempt in range(3):
            self._space()
            try:
                response = self.client.get(url)
            except httpx.HTTPError as e:  # connection refused, timeouts, TLS: not OSErrors in httpx
                raise SefariaError(f"Sefaria unreachable: {type(e).__name__}") from e
            if response.status_code in (429, 502, 503, 504) and attempt < 2:
                time.sleep(2**attempt)
                continue
            if response.status_code != 200:
                raise SefariaError(f"{response.status_code} for {url}")
            try:
                data = response.json()  # a 200 HTML page (a challenge, a proxy) is not JSON
            except ValueError as e:
                raise SefariaError(f"not JSON from {url}") from e
            if self.cache is not None and not _is_error(data):
                self.cache.write(url, data)
            return data
        raise SefariaError(f"gave up on {url}")  # pragma: no cover

    def _space(self) -> None:
        """Requests may overlap, but start at least min_interval apart."""
        if allowed := before_request.get():
            allowed()
        with self._lock:
            wait = self.min_interval - (time.monotonic() - self._last)
            if wait > 0:
                time.sleep(wait)
            self._last = time.monotonic()
            self.requests += 1

    def versions(self, index_title: str) -> list[dict[str, Any]]:
        data = self._get(f"texts/versions/{urllib.parse.quote(index_title)}")
        if not isinstance(data, list):
            raise SefariaError(f"unexpected versions response for {index_title}")
        return data

    def section(self, ref: str, versions: list[tuple[str, str]]) -> Section:
        """Text of one section in the given (language, versionTitle) pairs; language is 'hebrew'/'english'."""
        params = [("version", f"{lang}|{title}") for lang, title in versions]
        data = self._get(f"v3/texts/{urllib.parse.quote(ref)}", params)
        if "error" in data:
            raise SefariaError(str(data["error"]))
        found = [
            VersionText(
                language=v.get("language", ""),
                title=v.get("versionTitle", ""),
                license=v.get("license") or "unknown",
                text=v.get("text"),
                source=v.get("versionSource"),
            )
            for v in data.get("versions", [])
        ]
        return Section(
            ref=data.get("ref", ref),
            he_ref=data.get("heRef", ""),
            next_ref=data.get("next"),
            section_names=list(data.get("sectionNames") or []),
            versions=found,
        )

    def links(self, ref: str) -> list[Link]:
        """The connections of a section or a line, each with the line it is on. It is the request that
        `linked` sends, with other things kept of the answer, so it is cached under a name of its own."""
        data = self._lookup(
            f"links/{urllib.parse.quote(ref, safe='')}",
            [("with_text", "0")],
            None,
            _trim_anchors,
            cache_errors=False,
            max_bytes=LINKS_MAX_BYTES,
            kept_as="anchors",
        )
        if not isinstance(data, list):
            raise SefariaError(f"no links for {ref}: {data}")
        return [Link(x["anchor"], x["ref"], x["category"], x["type"]) for x in data]

    def calendars(self, day: str) -> list[dict[str, Any]]:
        """Learning schedules (Daf Yomi, Parashah, ...) for a date YYYY-MM-DD."""
        y, m, d = day.split("-")
        data = self._get("calendars", [("year", y), ("month", str(int(m))), ("day", str(int(d)))])
        items = data.get("calendar_items", []) if isinstance(data, dict) else []
        return [i for i in items if isinstance(i, dict)]

    # ---- lookups for one question (see lookup.py) ----------------------------------------------------
    #
    # Unlike ingest, a lookup must replay exactly from its recordings, so what it caches is what the
    # code saw: an unknown ref (Sefaria's {"error"} or a 404) and an oversized response are cached
    # as errors too. A transient failure (no connection, 5xx, a search error) is never cached. The
    # text of a version that is not openly licensed is never cached at all, only whether it had any.
    # A word of the dictionary is not part of a question, so none of its errors is cached: a 404 or
    # an {"error"} kept on disk would say "no entry" of that word forever.

    def _lookup(
        self,
        path: str,
        params: list[tuple[str, str]],
        body: dict[str, Any] | None,
        trim: Callable[[Any], Any],
        cache_errors: bool,
        keep: Callable[[], bool] = lambda: True,
        max_bytes: int | None = None,
        kept_as: str = "",
    ) -> Any:
        """`keep` is asked after `trim`: False for an answer that is good now but must not be cached.
        `kept_as` tells apart two uses of one request that keep different things of its answer."""
        max_bytes = max_bytes or self.max_bytes
        query = urllib.parse.urlencode(params)
        url = f"{BASE}/{path}" + (f"?{query}" if query else "")
        key = url if body is None else url + " " + json.dumps(body, ensure_ascii=False, sort_keys=True)
        if kept_as:
            key += f" ({kept_as})"
        if self.cache is not None:
            cached = self.cache.read(key)
            if cached is not MISS and (cache_errors or not _is_error(cached)):
                return cached
        if self.offline:
            raise SefariaUnreachable(f"no recorded response for {key}")
        for attempt in range(3):
            self._space()
            try:
                with self.client.stream("GET" if body is None else "POST", url, json=body) as response:
                    if response.status_code in (429, 502, 503, 504) and attempt < 2:
                        time.sleep(2**attempt)
                        continue
                    raw, too_large = bytearray(), False
                    if response.status_code == 200:
                        for chunk in response.iter_bytes():
                            raw += chunk
                            if len(raw) > max_bytes:
                                too_large = True
                                break
            except httpx.HTTPError as e:
                raise SefariaUnreachable(f"Sefaria unreachable: {type(e).__name__}") from e
            if response.status_code == 404:
                data: Any = {"error": "not found (404)"}
            elif response.status_code != 200:
                raise SefariaError(f"{response.status_code} for {url}")
            elif too_large:
                data = {"error": f"response larger than {max_bytes // 1000} KB"}
            else:
                try:
                    data = trim(json.loads(raw))
                except ValueError as e:
                    raise SefariaError(f"not JSON from {url}") from e
            if self.cache is not None and (cache_errors or not _is_error(data)) and keep():
                self.cache.write(key, data)
            return data
        raise SefariaError(f"gave up on {url}")  # pragma: no cover

    def text(self, ref: str, versions: list[str]) -> dict[str, Any]:
        """A ref in the given versions ("hebrew", "english" for the defaults, or "hebrew|Title"),
        with the list of all versions and their licenses. An unknown ref gives {"error": ...}."""
        data = self._lookup(
            f"v3/texts/{urllib.parse.quote(ref, safe='')}",
            [("version", v) for v in versions],
            None,
            _trim_text,
            cache_errors=True,
        )
        if not isinstance(data, dict):
            raise SefariaError(f"unexpected text response for {ref}")
        return data

    def shape(self, title: str) -> Any:
        """The shape of a work or a category ("Bavli"): its sections and the number of segments in
        each, with no text."""
        return self._lookup(
            f"shape/{urllib.parse.quote(title, safe='')}", [], None, lambda d: d, cache_errors=False
        )

    def linked(self, ref: str) -> list[dict[str, Any]]:
        """The places Sefaria links to a ref (its commentaries, the Talmud and midrash that quote
        it, its targumim), each as ref, category and work; no text. An unknown ref gives []."""
        data = self._lookup(
            f"links/{urllib.parse.quote(ref, safe='')}",
            [("with_text", "0")],
            None,
            _trim_links,
            cache_errors=True,
        )
        return data if isinstance(data, list) else []

    def words(
        self, word: str, lookup_ref: str, trim: Callable[[Any], Any], keep: Callable[[], bool]
    ) -> list[Any]:
        """Dictionary entries for a word as it stands in a passage (see dictionary.py, which says
        what of them is kept, and when). A word no lexicon has gives []; any error Sefaria answers
        with is raised, and never cached, so it is not mistaken for such a word."""
        data = self._lookup(
            f"words/{urllib.parse.quote(word, safe='')}",
            [("lookup_ref", lookup_ref)],
            None,
            trim,
            cache_errors=False,
            keep=keep,
        )
        if not isinstance(data, list):
            raise SefariaError(f"no dictionary answer for {word!r}: {data}")
        return data

    def search(self, query: str, size: int = 20) -> list[dict[str, Any]]:
        """Full-text search over the whole Sefaria library: hits (ref, version, lang, categories),
        best first; one hit per version, so a ref can appear several times."""
        body = {
            "query": query,
            "type": "text",
            "field": "naive_lemmatizer",
            "size": size,
            "slop": 10,
            "source_proj": True,
            "filters": [],
            "filter_fields": [],
            "aggs": [],
            "sort_method": "score",
            "sort_fields": ["pagesheetrank"],
            "sort_score_missing": 0.04,
            "sort_reverse": False,
        }
        data = self._lookup("search-wrapper/es8", [], body, _trim_search, cache_errors=False)
        if not isinstance(data, list):
            raise SefariaError(f"search failed for {query!r}: {data}")
        return data


class SefariaUnreachable(SefariaError):  # noqa: N818 - reads as a condition, like the others
    """No connection to Sefaria (or, replaying, no recording): stop asking for this question."""


def _is_error(data: Any) -> bool:
    return isinstance(data, dict) and "error" in data


def has_text(text: Any) -> bool:
    if isinstance(text, str):
        return bool(text.strip())
    if isinstance(text, list):
        return any(has_text(t) for t in text)
    return False


_VERSION_FIELDS = (
    "language", "languageFamilyName", "actualLanguage", "versionTitle", "license", "versionSource",
)  # fmt: skip
_TEXT_FIELDS = (
    "ref", "heRef", "sectionRef", "indexTitle", "heIndexTitle", "categories", "next", "sectionNames", "error",
)  # fmt: skip


def _trim_version(v: dict[str, Any]) -> dict[str, Any]:
    out = {k: v.get(k) for k in _VERSION_FIELDS}
    if is_open(v.get("license")):
        out["text"] = v.get("text")
    else:
        out["hasText"] = has_text(v.get("text"))  # never the text itself
    return out


def _trim_text(data: Any) -> Any:
    if not isinstance(data, dict):
        return data
    out = {k: data[k] for k in _TEXT_FIELDS if k in data}
    if "error" not in data:
        out["versions"] = [_trim_version(v) for v in data.get("versions", [])]
        out["available_versions"] = [
            {k: v.get(k) for k in _VERSION_FIELDS} for v in data.get("available_versions", [])
        ]
    return out


def _trim_links(data: Any) -> Any:
    if not isinstance(data, list):
        return data if isinstance(data, dict) and "error" in data else {"error": "unexpected links response"}
    return [
        {"ref": x["ref"], "category": x.get("category") or "", "work": x.get("index_title") or ""}
        for x in data
        if isinstance(x, dict) and isinstance(x.get("ref"), str)
    ]


def _trim_anchors(data: Any) -> Any:
    if not isinstance(data, list):
        return data if _is_error(data) else {"error": "unexpected links response"}
    return [
        {
            "anchor": x["anchorRef"],
            "ref": x["ref"],
            "category": x.get("category") or "",
            "type": x.get("type") or "",
        }
        for x in data
        if isinstance(x, dict) and x.get("anchorRef") and x.get("ref")
    ]


def _trim_search(data: Any) -> Any:
    if not isinstance(data, dict) or not isinstance(data.get("hits"), dict):
        return {"error": f"unexpected search response: {str(data)[:200]}"}
    return [
        {k: h.get("_source", {}).get(k) for k in ("ref", "version", "lang", "categories")}
        for h in data["hits"].get("hits", [])
        if h.get("_source", {}).get("ref")
    ]
