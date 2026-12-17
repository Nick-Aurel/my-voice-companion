"""Zero-cost fake providers. Default when no API keys are set."""

from __future__ import annotations

import asyncio
import math
import struct
from collections.abc import AsyncIterator, Sequence
from typing import Any

from app.providers.base import AudioClip, Brain, ChatMessage, Ears, Mouth

MOCK_SAMPLE_RATE = 24_000
MOCK_TRANSCRIPT = "How does this work?"
CANNED_SENTENCES = (
    "This is a mock answer.",
    "It has three short sentences.",
    "That lets us test the pipeline.",
)


def _is_cancelled(cancel_event: Any | None) -> bool:
    if cancel_event is None:
        return False
    if isinstance(cancel_event, set):
        return bool(cancel_event)
    return bool(getattr(cancel_event, "is_set", lambda: False)())


class MockEars(Ears):
    async def transcribe(
        self,
        audio: bytes,
        *,
        sample_rate: int = 16_000,
    ) -> str:
        _ = audio, sample_rate
        return MOCK_TRANSCRIPT


class MockBrain(Brain):
    """Streams a canned three-sentence answer word by word."""

    async def stream(
        self,
        *,
        system_prompt: str,
        history: Sequence[ChatMessage],
        user_message: str,
        cancel_event: Any | None = None,
    ) -> AsyncIterator[str]:
        _ = system_prompt, history, user_message
        answer = " ".join(CANNED_SENTENCES)
        for word in answer.split(" "):
            if _is_cancelled(cancel_event):
                return
            yield word + " "
            await asyncio.sleep(0)


class MockMouth(Mouth):
    """Returns a short 24 kHz mono PCM16 sine tone per request."""

    def __init__(self, *, duration_ms: int = 80, frequency_hz: float = 440.0) -> None:
        self.duration_ms = duration_ms
        self.frequency_hz = frequency_hz

    async def synthesize(self, text: str) -> AudioClip:
        _ = text
        n_samples = max(1, int(MOCK_SAMPLE_RATE * self.duration_ms / 1000))
        pcm = bytearray()
        for i in range(n_samples):
            t = i / MOCK_SAMPLE_RATE
            # Soft attack/release so the tone is not a click.
            envelope = min(1.0, i / 40, (n_samples - i) / 40)
            sample = int(0.3 * envelope * 32767 * math.sin(2 * math.pi * self.frequency_hz * t))
            pcm.extend(struct.pack("<h", sample))
        return AudioClip(pcm=bytes(pcm), sample_rate=MOCK_SAMPLE_RATE)
