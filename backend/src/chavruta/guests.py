"""What someone without an account may do: read.

Every route is closed unless it is named here (`gate` in api.py runs before all of them), so a route
added tomorrow needs an account until someone decides otherwise and writes it down. Two lists:

- `OPEN`: what must work with no account at all, such as signing in.
- `READS`: reading, open while `CHAVRUTA_GUEST_READING` is on. Not one of them calls the model, writes
  anything or shows whose something is.

A guest can still make the server fetch a daf from Sefaria. What the cache holds costs nothing and is
not limited. Requests that really go out are counted, per address and over all guests together, in
memory like the sign-in throttle.
"""

from __future__ import annotations

import ipaddress
from collections.abc import Iterator
from contextlib import contextmanager

from chavruta.sefaria import before_request
from chavruta.services import Throttle

OPEN: frozenset[tuple[str, str]] = frozenset(
    {
        ("GET", "/api/health"),
        ("GET", "/api/status"),
        ("POST", "/api/session"),
        ("DELETE", "/api/session"),
        ("POST", "/api/signup"),
        ("POST", "/api/password/reset"),  # whoever holds a reset link cannot sign in yet
        ("GET", "/api/billing/client"),  # Paddle's public token, for the checkout page
        ("POST", "/api/billing/paddle"),  # Paddle's webhook, checked by its signature
    }
)

READS: frozenset[tuple[str, str]] = frozenset(
    {
        ("GET", "/api/works"),
        ("GET", "/api/shas"),
        ("GET", "/api/sugya"),
        ("GET", "/api/links"),
        ("GET", "/api/anatomy"),
        ("GET", "/api/daf-yomi"),
        ("GET", "/api/words"),  # the dictionary, for a word of the passage it is asked about
    }
)


class GuestLimitError(Exception):
    """Guests asked for more than their share; it passes within a minute."""


def _network(address: str) -> str:
    """The address, or for IPv6 its /64: one home or phone holds a whole /64, and would otherwise be
    a new guest with every request."""
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return address
    if isinstance(ip, ipaddress.IPv4Address):
        return address
    if ip.ipv4_mapped is not None:
        return str(ip.ipv4_mapped)
    return str(ipaddress.ip_network((ip, 64), strict=False))


class GuestLimits:
    """Per minute. A daf takes three requests and a word one, so an address has room for a class behind
    one router. A daf new to the cache takes about three to nine requests to Sefaria and one for its
    links, and a new word one, plus one the first time for the license of each lexicon that has it."""

    def __init__(self, requests: int = 300, fetches: int = 120, fetches_together: int = 300) -> None:
        self._requests = Throttle(limit=requests)
        self._fetches = Throttle(limit=fetches)
        self._together = Throttle(limit=fetches_together)

    @staticmethod
    def _take(throttle: Throttle, key: tuple[str, str]) -> None:
        if throttle.blocked(key):
            raise GuestLimitError("too many requests from guests; wait a minute, or sign in")
        throttle.fail(key)  # here a "failure" is a use: every one counts

    def take(self, address: str) -> None:
        self._take(self._requests, (_network(address), "guest"))

    @contextmanager
    def fetching(self, address: str) -> Iterator[None]:
        """While it is open, every request sent to Sefaria counts against the guests' limits."""

        def one() -> None:
            self._take(self._fetches, (_network(address), "guest"))
            self._take(self._together, ("*", "guests"))

        token = before_request.set(one)
        try:
            yield
        finally:
            before_request.reset(token)
