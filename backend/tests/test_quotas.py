"""Natural-voice pool and provider counters."""

from __future__ import annotations

from app.quotas import NaturalVoicePool, ProviderCounters


def test_visitor_pool_exhausts_without_touching_owner_reserve() -> None:
    pool = NaturalVoicePool(daily_pool=2, owner_reserve=5)
    assert pool.try_consume(1) is True
    assert pool.try_consume(1) is True
    assert pool.try_consume(1) is False
    assert pool.status().owner_remaining == 5
    assert pool.try_consume(1, owner=True) is True
    assert pool.status().owner_remaining == 4


def test_visitor_available() -> None:
    pool = NaturalVoicePool(daily_pool=1, owner_reserve=0)
    assert pool.visitor_available(1) is True
    assert pool.try_consume(1) is True
    assert pool.visitor_available(1) is False


def test_provider_counters_bump() -> None:
    counters = ProviderCounters()
    assert counters.get("groq") == 0
    assert counters.bump("groq", 2) == 2
    assert counters.get("groq") == 2
