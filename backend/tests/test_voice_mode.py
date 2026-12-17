"""Mode decision: natural vs browser vs typing (step 2.7)."""

from __future__ import annotations

import pytest

from app.voice_mode import decide_voice_mode, is_firefox


def test_natural_when_pool_available() -> None:
    decision = decide_voice_mode(
        recognition=True,
        synthesis=True,
        pool_available=True,
        force_empty_pool=False,
    )
    assert decision.mode == "natural"


def test_browser_when_pool_empty() -> None:
    decision = decide_voice_mode(
        recognition=True,
        synthesis=True,
        pool_available=False,
        force_empty_pool=False,
    )
    assert decision.mode == "browser"
    assert "natural-voice limit" in decision.reason.lower() or "browser voice" in decision.reason.lower()


def test_simulate_empty_pool_forces_browser() -> None:
    decision = decide_voice_mode(
        recognition=True,
        synthesis=True,
        pool_available=True,
        force_empty_pool=True,
    )
    assert decision.mode == "browser"


def test_firefox_gets_typing_path_when_pool_empty() -> None:
    assert is_firefox("Mozilla/5.0 (Macintosh; …) Firefox/120.0")
    decision = decide_voice_mode(
        recognition=False,
        synthesis=True,
        pool_available=False,
        user_agent="Mozilla/5.0 Firefox/120.0",
        force_empty_pool=False,
    )
    assert decision.mode == "text"
    assert "type" in decision.reason.lower()


def test_firefox_can_still_use_natural_when_pool_available() -> None:
    decision = decide_voice_mode(
        recognition=False,
        synthesis=True,
        pool_available=True,
        user_agent="Mozilla/5.0 Firefox/120.0",
        force_empty_pool=False,
    )
    assert decision.mode == "natural"


@pytest.mark.parametrize(
    "ua,expected",
    [
        ("Mozilla/5.0 Firefox/121.0", True),
        ("Mozilla/5.0 Chrome/120.0", False),
        ("Mozilla/5.0 Edg/120.0", False),
        (None, False),
    ],
)
def test_is_firefox(ua: str | None, expected: bool) -> None:
    assert is_firefox(ua) is expected
