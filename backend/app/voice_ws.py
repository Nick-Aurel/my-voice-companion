"""WebSocket /voice protocol handler (JSON messages from design.md 6.5)."""

from __future__ import annotations

import json
import re
import time
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect

from app.audio_frames import chunk_pcm, turn_number_from_id
from app.providers.mock import (
    CANNED_SENTENCES,
    MOCK_SAMPLE_RATE,
    MockBrain,
    MockEars,
    MockMouth,
)
from app.ratelimit import origin_allowed, ticket_store
from app.session import InvalidTransition, SessionState, VoiceSession

PROTOCOL_VERSION = 1
_SENTENCE_END = re.compile(r"(?<=[.!?])\s+")


def _state_event(state: SessionState) -> dict[str, str]:
    return {"type": "state_change", "state": state.value}


def _flush_sentences(buffer: str) -> tuple[list[str], str]:
    """Split completed sentences; return (sentences, remainder)."""
    parts = _SENTENCE_END.split(buffer)
    if len(parts) == 1:
        # No terminator yet — treat trailing terminator-only buffer as complete.
        stripped = buffer.strip()
        if stripped and stripped[-1] in ".!?":
            return [stripped], ""
        return [], buffer
    *complete, remainder = parts
    sentences = [part.strip() for part in complete if part.strip()]
    return sentences, remainder


async def _send(ws: WebSocket, payload: dict[str, Any]) -> None:
    await ws.send_json(payload)


async def _send_sentence_audio(
    ws: WebSocket,
    *,
    turn_id: str,
    sentence_id: int,
    text: str,
    mouth: MockMouth,
) -> None:
    """Synthesize one sentence and push sequenced PCM frames."""
    if not text.strip():
        return
    clip = await mouth.synthesize(text)
    turn_number = turn_number_from_id(turn_id)
    for frame in chunk_pcm(
        clip.pcm,
        turn_number=turn_number,
        sentence_id=sentence_id,
    ):
        await ws.send_bytes(frame)


async def _run_client_transcript_turn(
    ws: WebSocket,
    session: VoiceSession,
    *,
    turn_id: str,
    text: str,
    endpoint_silence_ms: int,
    stt_ms: int = 0,
) -> None:
    """Drive mocks for one browser-ears / natural-ears turn and emit events."""
    t0 = time.perf_counter()

    # Ensure we are LISTENING, then enter THINKING.
    if session.state == SessionState.IDLE:
        session.start_listening()
        await _send(ws, _state_event(session.state))
    if session.state == SessionState.LISTENING:
        # Prefer the client's turn id for this utterance.
        session.turn_id = turn_id
        session.endpoint()
    elif session.state == SessionState.THINKING:
        session.turn_id = turn_id
    else:
        await _send(
            ws,
            {
                "type": "notice",
                "message": "I'm still finishing the last answer. Try again in a moment.",
            },
        )
        return

    await _send(ws, _state_event(session.state))

    brain = MockBrain()
    mouth = MockMouth()
    cancel_event: set[str] = set()
    buffer = ""
    sentence_id = 0
    first_token_ms: float | None = None
    first_audio_ms: float | None = None
    speaking_started = False

    async def _emit_sentence(sentence: str) -> None:
        nonlocal sentence_id, speaking_started, first_audio_ms
        sentence_id += 1
        if not speaking_started:
            try:
                session.first_audio()
            except InvalidTransition:
                pass
            speaking_started = True
            first_audio_ms = (time.perf_counter() - t0) * 1000
            await _send(ws, _state_event(session.state))
        await _send(
            ws,
            {
                "type": "sentence",
                "turnId": turn_id,
                "sentenceId": sentence_id,
                "text": sentence,
            },
        )
        if session.is_cancelled(turn_id):
            cancel_event.add(turn_id)
            return
        await _send_sentence_audio(
            ws,
            turn_id=turn_id,
            sentence_id=sentence_id,
            text=sentence,
            mouth=mouth,
        )

    async for delta in brain.stream(
        system_prompt="You are a helpful voice companion.",
        history=[],
        user_message=text,
        cancel_event=cancel_event,
    ):
        if session.is_cancelled(turn_id):
            cancel_event.add(turn_id)
            break
        if first_token_ms is None:
            first_token_ms = (time.perf_counter() - t0) * 1000
        await _send(
            ws,
            {"type": "assistant_text_delta", "turnId": turn_id, "text": delta},
        )
        buffer += delta
        sentences, buffer = _flush_sentences(buffer)
        for sentence in sentences:
            await _emit_sentence(sentence)
            if session.is_cancelled(turn_id):
                break
        if session.is_cancelled(turn_id):
            break

    # Flush any trailing sentence without a trailing space after punctuation.
    trailing = buffer.strip()
    if trailing and not session.is_cancelled(turn_id):
        await _emit_sentence(trailing)

    if session.is_cancelled(turn_id):
        return

    response_ms = (time.perf_counter() - t0) * 1000
    await _send(
        ws,
        {
            "type": "metrics",
            "turnId": turn_id,
            "endpointMs": endpoint_silence_ms,
            "sttMs": stt_ms,
            "firstTokenMs": int(first_token_ms or 0),
            "firstAudioMs": int(first_audio_ms or 0),
            "responseMs": int(response_ms),
            "interSentenceGapMs": 0,
        },
    )

    if session.state == SessionState.SPEAKING:
        session.answer_finished()
        await _send(ws, _state_event(session.state))
    elif session.state == SessionState.THINKING and sentence_id == 0:
        # Empty mock answer — still leave thinking.
        try:
            session.first_audio()
            session.answer_finished()
        except InvalidTransition:
            pass
        await _send(ws, _state_event(session.state))


async def _run_audio_endpoint_turn(
    ws: WebSocket,
    session: VoiceSession,
    *,
    audio: bytes,
    endpoint_silence_ms: int,
) -> None:
    """Transcribe buffered PCM with mock ears, then run the brain turn."""
    if session.state == SessionState.IDLE:
        session.start_listening()
        await _send(ws, _state_event(session.state))

    if not audio:
        await _send(ws, {"type": "notice", "message": "Didn't catch that."})
        return

    turn_id = session.turn_id or "t_unknown"
    t_stt = time.perf_counter()
    text = (await MockEars().transcribe(audio, sample_rate=16_000)).strip()
    stt_ms = int((time.perf_counter() - t_stt) * 1000)

    if not text:
        await _send(ws, {"type": "notice", "message": "Didn't catch that."})
        return

    await _send(
        ws,
        {"type": "final_transcript", "turnId": turn_id, "text": text},
    )
    await _run_client_transcript_turn(
        ws,
        session,
        turn_id=turn_id,
        text=text,
        endpoint_silence_ms=endpoint_silence_ms,
        stt_ms=stt_ms,
    )


async def handle_voice_socket(websocket: WebSocket, ticket: str | None) -> None:
    """Accept or refuse the handshake, then process JSON and binary audio."""
    origin = websocket.headers.get("origin")
    if not origin_allowed(origin):
        await websocket.close(code=1008)
        return

    record = ticket_store.validate(ticket, consume=True)
    if record is None:
        await websocket.close(code=1008)
        return

    await websocket.accept()

    session = VoiceSession()
    endpoint_silence_ms = 800
    started = False
    audio_buffer = bytearray()

    try:
        while True:
            message = await websocket.receive()
            if message["type"] == "websocket.disconnect":
                return

            raw_bytes = message.get("bytes")
            if raw_bytes is not None:
                if not started:
                    continue
                # Buffer uplink PCM only while we are listening for the user.
                if session.state in (SessionState.IDLE, SessionState.LISTENING):
                    if session.state == SessionState.IDLE:
                        session.start_listening()
                        await _send(websocket, _state_event(session.state))
                    audio_buffer.extend(raw_bytes)
                continue

            raw_text = message.get("text")
            if raw_text is None:
                continue

            try:
                payload = json.loads(raw_text)
            except json.JSONDecodeError:
                await _send(
                    websocket,
                    {
                        "type": "error",
                        "message": "That message was not valid. Tap to try again.",
                    },
                )
                continue

            msg_type = payload.get("type")

            if msg_type == "start_session":
                if payload.get("protocolVersion") != PROTOCOL_VERSION:
                    await _send(
                        websocket,
                        {
                            "type": "error",
                            "message": "This app version is out of date. Refresh and try again.",
                        },
                    )
                    await websocket.close(code=1008)
                    return
                endpoint_silence_ms = int(payload.get("endpointSilenceMs") or 800)
                started = True
                audio_buffer.clear()
                await _send(
                    websocket,
                    {
                        "type": "voice_mode",
                        "mode": "natural",
                        "reason": "Using the free mock voice for now.",
                    },
                )
                await _send(
                    websocket,
                    {
                        "type": "audio_format",
                        "sampleRate": MOCK_SAMPLE_RATE,
                        "encoding": "pcm_s16le",
                    },
                )
                if session.state == SessionState.IDLE:
                    session.start_listening()
                await _send(websocket, _state_event(session.state))
                continue

            if not started:
                await _send(
                    websocket,
                    {
                        "type": "error",
                        "message": "Start a session first, then try again.",
                    },
                )
                continue

            if msg_type == "client_transcript":
                turn_id = str(payload.get("turnId") or session.turn_id or "t_unknown")
                text = str(payload.get("text") or "").strip()
                if not text:
                    await _send(
                        websocket,
                        {"type": "notice", "message": "Didn't catch that."},
                    )
                    continue
                audio_buffer.clear()
                await _run_client_transcript_turn(
                    websocket,
                    session,
                    turn_id=turn_id,
                    text=text,
                    endpoint_silence_ms=endpoint_silence_ms,
                )
                continue

            if msg_type == "release":
                # End of user audio: silence endpoint or hold-to-talk release.
                buffered = bytes(audio_buffer)
                audio_buffer.clear()
                await _run_audio_endpoint_turn(
                    websocket,
                    session,
                    audio=buffered,
                    endpoint_silence_ms=endpoint_silence_ms,
                )
                continue

            if msg_type == "interrupt":
                audio_buffer.clear()
                if session.turn_id:
                    session.cancel_turn(session.turn_id)
                if session.state == SessionState.THINKING:
                    session.cancel_while_thinking()
                elif session.state == SessionState.SPEAKING:
                    session.speech_detected()
                    session.confirm_interrupt()
                elif session.state == SessionState.DUCKED:
                    session.confirm_interrupt()
                await _send(websocket, _state_event(session.state))
                continue

            if msg_type == "playback_progress":
                continue

            if msg_type == "end_session":
                await websocket.close(code=1000)
                return

            await _send(
                websocket,
                {
                    "type": "notice",
                    "message": "I didn't understand that message.",
                },
            )
    except WebSocketDisconnect:
        return


# Re-export for tests that want the canned sentence count.
EXPECTED_MOCK_SENTENCE_COUNT = len(CANNED_SENTENCES)
