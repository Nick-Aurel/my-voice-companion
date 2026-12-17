"""Per-provider daily counters and the shared natural-voice pool (3.6.1)."""

from __future__ import annotations

import os
import threading
from dataclasses import dataclass
from datetime import date


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        return max(0, int(raw))
    except ValueError:
        return default


@dataclass
class PoolStatus:
    visitor_remaining: int
    owner_remaining: int
    visitor_limit: int
    owner_reserve: int


class NaturalVoicePool:
    """
    Mouth-request pool shared by demo visitors, plus an owner reserve.
    Visitors never spend the owner reserve. When the visitor pool is empty,
    sessions should switch to browser voice.
    """

    def __init__(
        self,
        *,
        daily_pool: int | None = None,
        owner_reserve: int | None = None,
    ) -> None:
        self.visitor_limit = (
            daily_pool
            if daily_pool is not None
            else _env_int("NATURAL_VOICE_DAILY_POOL", 60)
        )
        self.owner_reserve = (
            owner_reserve
            if owner_reserve is not None
            else _env_int("NATURAL_VOICE_OWNER_RESERVE", 30)
        )
        self._day = date.today()
        self._visitor_used = 0
        self._owner_used = 0
        self._lock = threading.Lock()

    def _roll_day(self) -> None:
        today = date.today()
        if today != self._day:
            self._day = today
            self._visitor_used = 0
            self._owner_used = 0

    def status(self) -> PoolStatus:
        with self._lock:
            self._roll_day()
            return PoolStatus(
                visitor_remaining=max(0, self.visitor_limit - self._visitor_used),
                owner_remaining=max(0, self.owner_reserve - self._owner_used),
                visitor_limit=self.visitor_limit,
                owner_reserve=self.owner_reserve,
            )

    def visitor_available(self, amount: int = 1) -> bool:
        return self.status().visitor_remaining >= amount

    def try_consume(self, amount: int = 1, *, owner: bool = False) -> bool:
        """Spend mouth requests. Returns False when that pool cannot cover amount."""
        if amount <= 0:
            return True
        with self._lock:
            self._roll_day()
            if owner:
                if self._owner_used + amount > self.owner_reserve:
                    return False
                self._owner_used += amount
                return True
            if self._visitor_used + amount > self.visitor_limit:
                return False
            self._visitor_used += amount
            return True


class ProviderCounters:
    """Simple in-memory daily request counters per provider name."""

    def __init__(self) -> None:
        self._day = date.today()
        self._counts: dict[str, int] = {}
        self._lock = threading.Lock()

    def _roll(self) -> None:
        today = date.today()
        if today != self._day:
            self._day = today
            self._counts.clear()

    def bump(self, provider: str, amount: int = 1) -> int:
        with self._lock:
            self._roll()
            self._counts[provider] = self._counts.get(provider, 0) + amount
            return self._counts[provider]

    def get(self, provider: str) -> int:
        with self._lock:
            self._roll()
            return self._counts.get(provider, 0)


# Process-wide defaults (tests may replace these).
natural_voice_pool = NaturalVoicePool()
provider_counters = ProviderCounters()
