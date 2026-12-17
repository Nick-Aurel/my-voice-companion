"""Pick ears/mouth implementations from env; mock when a key is missing."""

from __future__ import annotations

import os

from app.providers.base import Ears, Mouth
from app.providers.groq import GroqEars, GroqMouth
from app.providers.mock import MockEars, MockMouth


def _order(name: str, default: str) -> list[str]:
    raw = os.getenv(name, default)
    return [part.strip().lower() for part in raw.split(",") if part.strip()]


def get_ears() -> Ears:
    for name in _order("STT_PROVIDER_ORDER", "groq,mock"):
        if name == "groq" and os.getenv("GROQ_API_KEY", "").strip():
            return GroqEars()
        if name == "mock":
            return MockEars()
    return MockEars()


def get_mouth() -> Mouth:
    for name in _order("TTS_PROVIDER_ORDER", "groq,mock"):
        if name == "groq" and os.getenv("GROQ_API_KEY", "").strip():
            return GroqMouth()
        if name == "mock":
            return MockMouth()
    return MockMouth()


def natural_voice_ready() -> bool:
    """True when a real mouth provider (not mock) is configured."""
    return bool(os.getenv("GROQ_API_KEY", "").strip()) and "groq" in _order(
        "TTS_PROVIDER_ORDER", "groq,mock"
    )
