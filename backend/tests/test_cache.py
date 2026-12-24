"""What the app keeps on disk of Sefaria's answers: how much, and for how long."""

from __future__ import annotations

import json
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import httpx2 as httpx
import pytest

from chavruta import cache
from chavruta.app import SEFARIA_TIMEOUT, sefaria_client
from chavruta.cache import MISS, DiskCache
from chavruta.config import Settings
from chavruta.eval_lookup import SEFARIA_RECORDINGS, _sefaria
from chavruta.sefaria import SefariaClient

BLOCK = 4096


def names(directory: Path) -> set[str]:
    return {p.name for p in directory.iterdir()}


def test_past_the_limit_what_was_not_read_for_longest_goes_first(tmp_path: Path) -> None:
    kept = DiskCache(tmp_path, max_bytes=10 * BLOCK)
    for i in range(10):
        kept.write(f"q{i}", i)
        os.utime(kept._path(f"q{i}"), (1000 + i, 1000 + i))
    assert len(names(tmp_path)) == 10  # small files count as the blocks they take
    assert kept.read("q0") == 0  # the oldest, and read just now
    kept.write("one more", None)
    left = {i for i in range(10) if kept.read(f"q{i}") is not MISS}
    assert left == {0, 3, 4, 5, 6, 7, 8, 9} and kept.read("one more") is None


def test_the_limit_counts_what_an_earlier_run_left(tmp_path: Path) -> None:
    before = DiskCache(tmp_path)
    for i in range(50):
        before.write(f"q{i}", "x" * 5000)
    DiskCache(tmp_path, max_bytes=10 * BLOCK).write("new", "y")
    assert sum(cache._on_disk(p.stat().st_size) for p in tmp_path.iterdir()) <= 10 * BLOCK


def test_recordings_have_no_limit_and_are_not_touched(tmp_path: Path) -> None:
    """The evaluation replays them, so one that went missing would be a question without its sources."""
    recorded = DiskCache(tmp_path)
    recorded.write("q", {"a": 1})
    os.utime(recorded._path("q"), (1000, 1000))
    assert recorded.read("q") == {"a": 1}
    assert recorded._path("q").stat().st_mtime == 1000
    client = _sefaria("replay")
    assert client.cache is not None and client.offline
    assert client.cache.directory == SEFARIA_RECORDINGS and client.cache.max_bytes is None


def test_the_app_has_a_limit_and_does_not_wait_long(tmp_path: Path) -> None:
    client = sefaria_client(Settings(data_dir=tmp_path, sefaria_cache_mb=70))
    assert client.cache is not None and client.cache.max_bytes == 70_000_000
    assert client.client.timeout.read == SEFARIA_TIMEOUT < 30
    assert client.client.timeout.connect == 5


def test_reading_writing_and_making_room_at_the_same_time(tmp_path: Path) -> None:
    kept = DiskCache(tmp_path, max_bytes=20 * BLOCK)
    stop = time.monotonic() + 1.0

    def use(worker: int) -> int:
        done = 0
        while time.monotonic() < stop:
            for i in range(60):
                key = f"q{(i * (worker + 1)) % 60}"
                found = kept.read(key)
                assert found is MISS or found == [key] * 200, found
                if found is MISS:
                    kept.write(key, [key] * 200)
                done += 1
        return done

    with ThreadPoolExecutor(8) as pool:
        assert all(n > 0 for n in pool.map(use, range(8)))
    left = list(tmp_path.iterdir())
    assert not [p for p in left if p.suffix == ".tmp"]
    assert 0 < sum(cache._on_disk(p.stat().st_size) for p in left) <= 20 * BLOCK


def test_a_half_written_file_is_removed_only_once_it_was_abandoned(tmp_path: Path) -> None:
    kept = DiskCache(tmp_path, max_bytes=2 * BLOCK)
    (tmp_path / "old.json.1.1.tmp").write_text("half")
    os.utime(tmp_path / "old.json.1.1.tmp", (1000, 1000))
    (tmp_path / "new.json.1.2.tmp").write_text("half")
    for i in range(3):
        kept.write(f"q{i}", i)
    assert "old.json.1.1.tmp" not in names(tmp_path) and "new.json.1.2.tmp" in names(tmp_path)


def test_a_damaged_file_is_a_miss_and_a_full_disk_is_not_an_error(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    asked = []

    def handler(request: httpx.Request) -> httpx.Response:
        asked.append(request.url.path)
        return httpx.Response(200, json={"calendar_items": [{"ref": "Niddah 12"}]})

    transport = httpx.MockTransport(handler)
    client = SefariaClient(tmp_path, httpx.Client(transport=transport), 0, max_cache_bytes=10 * BLOCK)
    assert client.calendars("2026-12-24") and len(asked) == 1
    (only,) = tmp_path.iterdir()
    only.write_text('{"calendar_items": [', encoding="utf-8")
    assert client.calendars("2026-12-24") and len(asked) == 2

    def full(*_: Any) -> int:
        raise OSError(28, "No space left on device")

    monkeypatch.setattr(cache, "_write", full)
    assert client.calendars("2026-12-25") == [{"ref": "Niddah 12"}]


def test_two_uses_of_one_request_do_not_read_each_other_s_answer(tmp_path: Path) -> None:
    """A question that follows the links of a verse and the screen that shows them send the same
    request and keep different things of it: whichever came first, the other one still works."""
    raw = [{"anchorRef": "Exodus 1:1", "ref": "Rashi on Exodus 1:1:1", "category": "Commentary",
            "type": "commentary", "index_title": "Rashi on Exodus", "sourceVersion": "x" * 500}]  # fmt: skip
    transport = httpx.MockTransport(lambda r: httpx.Response(200, json=raw))
    for first in ("linked", "links"):
        client = SefariaClient(tmp_path / first, httpx.Client(transport=transport), 0)
        getattr(client, first)("Exodus 1:1")
        (link,) = client.links("Exodus 1:1")
        assert (link.anchor_ref, link.ref) == ("Exodus 1:1", "Rashi on Exodus 1:1:1")
        assert client.linked("Exodus 1:1")[0]["work"] == "Rashi on Exodus"
    assert "xxx" not in "".join(p.read_text() for p in (tmp_path / "links").iterdir())  # only what is used
    assert json.loads(next((tmp_path / "links").iterdir()).read_text())


def test_one_request_makes_room_while_others_go_on(tmp_path: Path) -> None:
    kept = DiskCache(tmp_path, max_bytes=2 * BLOCK)
    kept.write("q", "kept")
    with kept._lock:  # someone is making room
        reader = threading.Thread(target=lambda: kept.read("q"))
        reader.start()
        reader.join(5)
        assert not reader.is_alive()
