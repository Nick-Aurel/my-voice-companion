"""Choose natural / browser / text voice mode for a session (design 3.3)."""

from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class VoiceModeDecision:
    mode: str  # natural | browser | text
    reason: str


def simulate_empty_pool() -> bool:
    """Dev-only switch: pretend the natural-voice visitor pool is empty."""
    return os.getenv("SIMULATE_EMPTY_VOICE_POOL", "").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


def is_firefox(user_agent: str | None) -> bool:
    if not user_agent:
        return False
    ua = user_agent.lower()
    # Exclude Chrome/Edge/Opera which also include "firefox" rarely; real Firefox
    # has "firefox/" and not "chrome/" or "edg/".
    return "firefox/" in ua and "chrome/" not in ua and "edg/" not in ua


def decide_voice_mode(
    *,
    recognition: bool,
    synthesis: bool,
    pool_available: bool,
    user_agent: str | None = None,
    force_empty_pool: bool | None = None,
) -> VoiceModeDecision:
    """
    Server picks the mode and a plain-language reason.
    Firefox (no recognition) gets the typing path.
    Empty natural-voice pool falls back to browser voice when synthesis exists.
    """
    empty = simulate_empty_pool() if force_empty_pool is None else force_empty_pool
    natural_ok = pool_available and not empty

    # Natural mode uses server ears (PCM); browser recognition is not required.
    if natural_ok:
        return VoiceModeDecision(
            mode="natural",
            reason="Using natural voice.",
        )

    # Firefox has no speech recognition → typing path (design 3.3).
    if is_firefox(user_agent):
        return VoiceModeDecision(
            mode="text",
            reason="Voice listening is not available in this browser. You can still type.",
        )

    if recognition or synthesis:
        return VoiceModeDecision(
            mode="browser",
            reason="Today's natural-voice limit is used up, switching to the browser voice.",
        )

    return VoiceModeDecision(
        mode="text",
        reason="Voice is not available right now. You can still type.",
    )
