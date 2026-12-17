"""Groq Whisper ears and Orpheus mouth. Used when GROQ_API_KEY is set."""

from __future__ import annotations

import os
from typing import Any

import httpx

from app.chunker import split_mouth_text
from app.providers.base import AudioClip, Ears, Mouth
from app.wavutil import pcm16_to_wav, wav_to_pcm

GROQ_BASE = "https://api.groq.com/openai/v1"
DEFAULT_STT_MODEL = "whisper-large-v3-turbo"
DEFAULT_TTS_MODEL = "canopylabs/orpheus-v1-english"
DEFAULT_TTS_VOICE = "hannah"
ORPHEUS_MAX_CHARS = 200


class GroqEars(Ears):
    def __init__(
        self,
        *,
        api_key: str | None = None,
        model: str | None = None,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self.api_key = api_key or os.getenv("GROQ_API_KEY", "")
        self.model = model or os.getenv("STT_MODEL", DEFAULT_STT_MODEL)
        self._client = client

    async def transcribe(
        self,
        audio: bytes,
        *,
        sample_rate: int = 16_000,
    ) -> str:
        if not self.api_key:
            raise RuntimeError("GROQ_API_KEY is missing")
        wav = pcm16_to_wav(audio, sample_rate=sample_rate)
        headers = {"Authorization": f"Bearer {self.api_key}"}
        files = {"file": ("audio.wav", wav, "audio/wav")}
        data = {"model": self.model, "language": "en"}
        if self._client is not None:
            response = await self._client.post(
                f"{GROQ_BASE}/audio/transcriptions",
                headers=headers,
                files=files,
                data=data,
            )
        else:
            async with httpx.AsyncClient(timeout=30) as client:
                response = await client.post(
                    f"{GROQ_BASE}/audio/transcriptions",
                    headers=headers,
                    files=files,
                    data=data,
                )
        response.raise_for_status()
        text = response.json().get("text", "")
        return str(text).strip()


class GroqMouth(Mouth):
    def __init__(
        self,
        *,
        api_key: str | None = None,
        model: str | None = None,
        voice: str | None = None,
        client: httpx.AsyncClient | None = None,
        max_chars: int = ORPHEUS_MAX_CHARS,
    ) -> None:
        self.api_key = api_key or os.getenv("GROQ_API_KEY", "")
        self.model = model or os.getenv("TTS_MODEL", DEFAULT_TTS_MODEL)
        self.voice = voice or os.getenv("TTS_VOICE", DEFAULT_TTS_VOICE)
        self.max_chars = max_chars
        self._client = client

    async def synthesize(self, text: str) -> AudioClip:
        pieces = split_mouth_text(text, max_chars=self.max_chars)
        if not pieces:
            return AudioClip(pcm=b"", sample_rate=24_000)

        pcm_parts: list[bytes] = []
        sample_rate = 24_000
        for piece in pieces:
            clip = await self._synthesize_one(piece)
            sample_rate = clip.sample_rate
            if clip.pcm:
                pcm_parts.append(clip.pcm)
        return AudioClip(pcm=b"".join(pcm_parts), sample_rate=sample_rate)

    async def _synthesize_one(self, text: str) -> AudioClip:
        if not self.api_key:
            raise RuntimeError("GROQ_API_KEY is missing")
        headers = {"Authorization": f"Bearer {self.api_key}"}
        body: dict[str, Any] = {
            "model": self.model,
            "voice": self.voice,
            "input": text,
            "response_format": "wav",
        }
        if self._client is not None:
            response = await self._client.post(
                f"{GROQ_BASE}/audio/speech",
                headers=headers,
                json=body,
            )
        else:
            async with httpx.AsyncClient(timeout=60) as client:
                response = await client.post(
                    f"{GROQ_BASE}/audio/speech",
                    headers=headers,
                    json=body,
                )
        response.raise_for_status()
        pcm, sample_rate = wav_to_pcm(response.content)
        return AudioClip(pcm=pcm, sample_rate=sample_rate, encoding="pcm_s16le")
