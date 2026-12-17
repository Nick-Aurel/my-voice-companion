"""Server cancel stops the mock brain stream mid-turn."""

from __future__ import annotations

import pytest

from app.providers.mock import MockBrain
from app.session import VoiceSession


@pytest.mark.asyncio
async def test_cancel_turn_stops_mock_brain_stream() -> None:
    session = VoiceSession()
    turn_id = session.start_listening()
    session.endpoint()
    session.first_audio()

    cancel_event: set[str] = set()
    brain = MockBrain()
    chunks: list[str] = []

    async def consume() -> None:
        async for delta in brain.stream(
            system_prompt="x",
            history=[],
            user_message="hi",
            cancel_event=cancel_event,
        ):
            chunks.append(delta)
            if len(chunks) == 2:
                session.cancel_turn(turn_id)
                cancel_event.add(turn_id)
                session.speech_detected()
                session.confirm_interrupt()

    await consume()
    assert session.is_cancelled(turn_id)
    # Full canned answer is more than two words; cancel should truncate.
    assert 0 < len(chunks) < 20
