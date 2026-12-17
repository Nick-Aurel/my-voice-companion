import struct

import pytest

from app.providers.mock import (
    CANNED_SENTENCES,
    MOCK_SAMPLE_RATE,
    MOCK_TRANSCRIPT,
    MockBrain,
    MockEars,
    MockMouth,
)


@pytest.mark.asyncio
async def test_mock_ears_returns_canned_transcript() -> None:
    ears = MockEars()
    text = await ears.transcribe(b"\x00\x00" * 100)
    assert text == MOCK_TRANSCRIPT


@pytest.mark.asyncio
async def test_mock_brain_streams_three_sentences() -> None:
    brain = MockBrain()
    chunks: list[str] = []
    async for chunk in brain.stream(
        system_prompt="test",
        history=[],
        user_message="hello",
    ):
        chunks.append(chunk)
    joined = "".join(chunks)
    for sentence in CANNED_SENTENCES:
        assert sentence in joined


@pytest.mark.asyncio
async def test_mock_mouth_returns_24khz_pcm_tone() -> None:
    mouth = MockMouth(duration_ms=50)
    clip = await mouth.synthesize("Hello.")
    assert clip.sample_rate == MOCK_SAMPLE_RATE
    assert clip.encoding == "pcm_s16le"
    assert len(clip.pcm) > 0
    assert len(clip.pcm) % 2 == 0
    # First sample should be a valid int16.
    struct.unpack_from("<h", clip.pcm, 0)
