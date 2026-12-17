"""Ears, brain, and mouth provider interfaces.

Every external model sits behind one of these so the app can run with mocks
(zero keys) or swap in real providers later without changing the turn manager.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import AsyncIterator, Sequence
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class ChatMessage:
    role: str
    content: str


@dataclass(frozen=True)
class AudioClip:
    """Raw PCM samples ready for the playback queue."""

    pcm: bytes
    sample_rate: int
    encoding: str = "pcm_s16le"


class Ears(ABC):
    """Speech-to-text: audio in, transcript out."""

    @abstractmethod
    async def transcribe(
        self,
        audio: bytes,
        *,
        sample_rate: int = 16_000,
    ) -> str:
        """Return the final transcript for one utterance of PCM audio."""


class Brain(ABC):
    """Language model: streams text deltas for one turn."""

    @abstractmethod
    async def stream(
        self,
        *,
        system_prompt: str,
        history: Sequence[ChatMessage],
        user_message: str,
        cancel_event: Any | None = None,
    ) -> AsyncIterator[str]:
        """Yield text chunks until the answer is complete or the turn is cancelled."""
        raise NotImplementedError
        yield ""  # pragma: no cover — marks this as an async generator for type checkers


class Mouth(ABC):
    """Text-to-speech: one text blob in, one PCM clip out."""

    @abstractmethod
    async def synthesize(self, text: str) -> AudioClip:
        """Synthesize speech for ``text`` as PCM (provider-native sample rate)."""
