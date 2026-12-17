"""Groq mouth splits long text before calling the API."""

from __future__ import annotations

import httpx
import pytest

from app.providers.groq import GroqMouth
from app.wavutil import pcm16_to_wav


@pytest.mark.asyncio
async def test_groq_mouth_splits_over_200_chars(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[str] = []

    async def handler(request: httpx.Request) -> httpx.Response:
        body = request.read()
        import json

        payload = json.loads(body)
        calls.append(payload["input"])
        assert len(payload["input"]) <= 200
        wav = pcm16_to_wav(b"\x00\x00" * 8, sample_rate=24_000)
        return httpx.Response(200, content=wav)

    transport = httpx.MockTransport(handler)
    client = httpx.AsyncClient(transport=transport)
    mouth = GroqMouth(api_key="test-key", client=client, max_chars=200)

    long = ("Hello world. " * 30).strip()
    assert len(long) > 200
    clip = await mouth.synthesize(long)
    await client.aclose()

    assert len(calls) >= 2
    assert all(len(item) <= 200 for item in calls)
    assert len(clip.pcm) > 0
    assert clip.sample_rate == 24_000
