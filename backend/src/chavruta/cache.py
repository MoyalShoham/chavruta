"""Answers kept on disk, one JSON file each, named by the hash of what was asked.

Two very different directories are kept this way. The recordings an evaluation replays are data: they
have no limit, and nothing here removes or touches one. The running app's cache is a convenience: it
has a limit (`max_bytes`), and past it the answers that were not read for the longest time go first.

Safe with requests in parallel, in this process or in another: a file appears whole, under its name, or
not at all, and one that is removed while someone is about to read it is a miss, which asks again.
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import logging
import os
import threading
import time
from pathlib import Path
from typing import Any

#: What `read` gives for an answer that is not kept (None is an answer: JSON's null).
MISS: Any = object()
#: Past the limit, room is made for a while and not for one file, so that it is not done at every write.
_KEEP = 0.9
#: What a file takes on the disk: small ones take a whole block, so a limit on bytes limits them too.
_BLOCK = 4096
#: A half-written file this old is of a process that stopped in the middle.
_ABANDONED = 3600.0
log = logging.getLogger(__name__)


class DiskCache:
    def __init__(self, directory: Path, max_bytes: int | None = None) -> None:
        self.directory = directory
        self.max_bytes = max_bytes
        self._bytes: int | None = None  # what the directory takes, once it was measured
        self._lock = threading.Lock()

    def _path(self, key: str) -> Path:
        return self.directory / (hashlib.sha256(key.encode()).hexdigest()[:24] + ".json")

    def read(self, key: str) -> Any:
        """The answer kept for this key, or MISS."""
        path = self._path(key)
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return MISS
        except ValueError:
            path.unlink(missing_ok=True)  # a damaged file is a miss, and is replaced
            return MISS
        if self.max_bytes is not None:
            with contextlib.suppress(OSError):  # removed since: it was read all the same
                os.utime(path)  # read now, so among the last to go
        return data

    def write(self, key: str, data: Any) -> None:
        path = self._path(key)
        if self.max_bytes is None:
            _write(path, data)  # a recording that cannot be written is a failure
            return
        try:
            size = _write(path, data)
        except OSError as e:  # a full disk: the answer is still good, only not kept
            log.warning("an answer could not be cached: %s", e)
            return
        with self._lock:
            # One request makes room at a time. A file written over another is counted twice until then.
            self._bytes = self._measure() if self._bytes is None else self._bytes + size
            if self._bytes > self.max_bytes:
                self._make_room(int(self.max_bytes * _KEEP))

    def _files(self) -> list[tuple[float, int, str]]:
        """Every file here: when it was last read or written, what it takes, and where it is."""
        found = []
        with os.scandir(self.directory) as entries:
            for entry in entries:
                try:
                    stat = entry.stat()
                except FileNotFoundError:
                    continue
                if entry.name.endswith((".json", ".tmp")):
                    found.append((stat.st_mtime, _on_disk(stat.st_size), entry.path))
        return found

    def _measure(self) -> int:
        return sum(size for _, size, _ in self._files())

    def _make_room(self, target: int) -> None:
        files = sorted(self._files())
        total = sum(size for _, size, _ in files)
        removed = 0
        for at, size, path in files:
            if total <= target:
                break
            if path.endswith(".tmp") and time.time() - at < _ABANDONED:
                continue  # being written
            try:
                Path(path).unlink(missing_ok=True)
            except OSError as e:
                log.warning("a cached answer could not be removed: %s", e)
                continue
            total -= size
            removed += 1
        self._bytes = total
        log.info("the cache was full: %d answers removed, %d bytes kept", removed, total)


def _on_disk(size: int) -> int:
    return -(-size // _BLOCK) * _BLOCK


def _write(path: Path, data: Any) -> int:
    """Atomically: a reader never sees half a file, even with lookups running in parallel."""
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False).encode("utf-8")
    tmp = path.with_name(f"{path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
    tmp.write_bytes(text)
    os.replace(tmp, path)
    return _on_disk(len(text))
