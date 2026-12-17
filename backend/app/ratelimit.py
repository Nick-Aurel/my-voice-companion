"""Session tickets, per-IP rate limits, and WebSocket Origin checks."""

from __future__ import annotations

import os
import secrets
import threading
import time
import uuid
from dataclasses import dataclass


DEFAULT_TICKET_TTL_SEC = 300
DEFAULT_SESSION_RATE = 20  # POST /api/session per IP per window
DEFAULT_SESSION_WINDOW_SEC = 60


def get_allowed_origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "")
    return [part.strip().rstrip("/") for part in raw.split(",") if part.strip()]


def origin_allowed(origin: str | None) -> bool:
    """Return True only when Origin is present and listed in ALLOWED_ORIGINS."""
    if not origin:
        return False
    normalized = origin.strip().rstrip("/")
    return normalized in get_allowed_origins()


@dataclass
class TicketRecord:
    ticket: str
    session_id: str
    expires_at: float
    consumed: bool = False


class TicketStore:
    """In-memory short-lived session tickets (single-process; fine for mock/demo)."""

    def __init__(self, ttl_sec: float = DEFAULT_TICKET_TTL_SEC) -> None:
        self.ttl_sec = ttl_sec
        self._lock = threading.Lock()
        self._tickets: dict[str, TicketRecord] = {}

    def mint(self) -> TicketRecord:
        self._purge()
        record = TicketRecord(
            ticket=secrets.token_urlsafe(24),
            session_id=f"s_{uuid.uuid4().hex[:12]}",
            expires_at=time.monotonic() + self.ttl_sec,
        )
        with self._lock:
            self._tickets[record.ticket] = record
        return record

    def validate(self, ticket: str | None, *, consume: bool = True) -> TicketRecord | None:
        if not ticket:
            return None
        self._purge()
        with self._lock:
            record = self._tickets.get(ticket)
            if record is None:
                return None
            if record.expires_at < time.monotonic():
                del self._tickets[ticket]
                return None
            if record.consumed:
                return None
            if consume:
                record.consumed = True
            return record

    def _purge(self) -> None:
        now = time.monotonic()
        with self._lock:
            expired = [key for key, rec in self._tickets.items() if rec.expires_at < now]
            for key in expired:
                del self._tickets[key]


class IpRateLimiter:
    """Simple fixed-window counter keyed by client IP."""

    def __init__(
        self,
        *,
        limit: int = DEFAULT_SESSION_RATE,
        window_sec: float = DEFAULT_SESSION_WINDOW_SEC,
    ) -> None:
        self.limit = limit
        self.window_sec = window_sec
        self._lock = threading.Lock()
        self._windows: dict[str, tuple[float, int]] = {}

    def allow(self, ip: str) -> bool:
        now = time.monotonic()
        with self._lock:
            start, count = self._windows.get(ip, (now, 0))
            if now - start >= self.window_sec:
                start, count = now, 0
            if count >= self.limit:
                self._windows[ip] = (start, count)
                return False
            self._windows[ip] = (start, count + 1)
            return True


ticket_store = TicketStore()
session_rate_limiter = IpRateLimiter()
