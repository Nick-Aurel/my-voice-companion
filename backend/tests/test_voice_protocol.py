"""Ticket, Origin, and mock event-sequence tests for step 2.2."""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from starlette.testclient import WebSocketTestSession

from app.audio_frames import FRAME_HEADER_SIZE
from app.main import app
from app.providers.mock import CANNED_SENTENCES, MOCK_TRANSCRIPT
from app.ratelimit import IpRateLimiter, TicketStore

ALLOWED = "http://localhost:3000"
FOREIGN = "https://evil.example"


def _recv_json(ws: WebSocketTestSession) -> dict[str, Any]:
    """Receive the next JSON message, skipping binary audio frames."""
    while True:
        message = ws.receive()
        if message.get("text") is not None:
            return json.loads(message["text"])
        if message.get("bytes") is not None:
            continue
        raise AssertionError(f"unexpected websocket message: {message!r}")


@pytest.fixture(autouse=True)
def _reset_security(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ALLOWED_ORIGINS", ALLOWED)
    fresh_tickets = TicketStore()
    fresh_limiter = IpRateLimiter()
    monkeypatch.setattr("app.ratelimit.ticket_store", fresh_tickets)
    monkeypatch.setattr("app.ratelimit.session_rate_limiter", fresh_limiter)
    monkeypatch.setattr("app.main.ticket_store", fresh_tickets)
    monkeypatch.setattr("app.main.session_rate_limiter", fresh_limiter)
    monkeypatch.setattr("app.voice_ws.ticket_store", fresh_tickets)


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


def _mint_ticket(client: TestClient) -> str:
    response = client.post("/api/session")
    assert response.status_code == 200
    body = response.json()
    assert "ticket" in body
    assert "sessionId" in body
    return body["ticket"]


def test_session_endpoint_returns_ticket(client: TestClient) -> None:
    response = client.post("/api/session")
    assert response.status_code == 200
    body = response.json()
    assert isinstance(body["ticket"], str) and body["ticket"]
    assert body["expiresInMs"] > 0


def test_voice_requires_ticket(client: TestClient) -> None:
    with pytest.raises(WebSocketDisconnect) as exc_info:
        with client.websocket_connect(
            "/voice",
            headers={"Origin": ALLOWED},
        ):
            pass
    assert exc_info.value.code == 1008


def test_voice_refuses_foreign_origin(client: TestClient) -> None:
    ticket = _mint_ticket(client)
    with pytest.raises(WebSocketDisconnect) as exc_info:
        with client.websocket_connect(
            f"/voice?ticket={ticket}",
            headers={"Origin": FOREIGN},
        ):
            pass
    assert exc_info.value.code == 1008


def test_voice_refuses_missing_origin(client: TestClient) -> None:
    ticket = _mint_ticket(client)
    with pytest.raises(WebSocketDisconnect) as exc_info:
        with client.websocket_connect(f"/voice?ticket={ticket}"):
            pass
    assert exc_info.value.code == 1008


def test_client_transcript_mock_event_sequence(client: TestClient) -> None:
    ticket = _mint_ticket(client)
    with client.websocket_connect(
        f"/voice?ticket={ticket}",
        headers={"Origin": ALLOWED},
    ) as ws:
        ws.send_json(
            {
                "type": "start_session",
                "protocolVersion": 1,
                "ticket": ticket,
                "answerMode": "voice+text",
                "voiceId": "default",
                "speakingSpeed": 1.0,
                "endpointSilenceMs": 800,
                "holdToTalk": False,
                "clientVoiceCapabilities": {"recognition": True, "synthesis": True},
            }
        )
        start_events = [_recv_json(ws), _recv_json(ws), _recv_json(ws)]
        assert start_events[0]["type"] == "voice_mode"
        assert start_events[1]["type"] == "audio_format"
        assert start_events[2] == {"type": "state_change", "state": "listening"}

        ws.send_json(
            {
                "type": "client_transcript",
                "turnId": "t_test",
                "text": "How does this work?",
            }
        )

        events: list[dict] = []
        audio_frames = 0
        while True:
            message = ws.receive()
            if message.get("bytes") is not None:
                assert len(message["bytes"]) > FRAME_HEADER_SIZE
                audio_frames += 1
                continue
            event = json.loads(message["text"])
            events.append(event)
            if event["type"] == "metrics":
                events.append(_recv_json(ws))
                break

    types = [event["type"] for event in events]
    assert types[0] == "state_change"
    assert events[0]["state"] == "thinking"
    assert "assistant_text_delta" in types
    assert "sentence" in types
    assert "metrics" in types
    assert types.index("sentence") < types.index("metrics")
    assert types[-1] == "state_change"
    assert events[-1]["state"] == "listening"
    assert audio_frames > 0

    sentences = [event["text"] for event in events if event["type"] == "sentence"]
    # First sentence alone, then the remainder batched (3.6.1).
    assert sentences[0] == CANNED_SENTENCES[0]
    assert sentences[1] == " ".join(CANNED_SENTENCES[1:])



def test_audio_buffer_release_runs_mock_ears(client: TestClient) -> None:
    """Binary PCM chunks + release → final_transcript + mock brain sequence."""
    ticket = _mint_ticket(client)
    with client.websocket_connect(
        f"/voice?ticket={ticket}",
        headers={"Origin": ALLOWED},
    ) as ws:
        ws.send_json(
            {
                "type": "start_session",
                "protocolVersion": 1,
                "ticket": ticket,
                "answerMode": "voice+text",
                "voiceId": "default",
                "speakingSpeed": 1.0,
                "endpointSilenceMs": 800,
                "holdToTalk": False,
                "clientVoiceCapabilities": {"recognition": False, "synthesis": False},
            }
        )
        for _ in range(3):
            _recv_json(ws)

        # 20 ms of silence-ish PCM16 at 16 kHz is enough for the mock ears.
        ws.send_bytes(b"\x00\x00" * 320)
        ws.send_bytes(b"\x01\x00" * 320)
        ws.send_json({"type": "release"})

        events: list[dict] = []
        while True:
            event = _recv_json(ws)
            events.append(event)
            if event["type"] == "metrics":
                events.append(_recv_json(ws))
                break

    types = [event["type"] for event in events]
    assert "final_transcript" in types
    final = next(event for event in events if event["type"] == "final_transcript")
    assert final["text"] == MOCK_TRANSCRIPT
    assert "assistant_text_delta" in types
    assert "sentence" in types
    assert "metrics" in types
    metrics = next(event for event in events if event["type"] == "metrics")
    assert metrics["endpointMs"] == 800


def test_release_with_empty_audio_notices(client: TestClient) -> None:
    ticket = _mint_ticket(client)
    with client.websocket_connect(
        f"/voice?ticket={ticket}",
        headers={"Origin": ALLOWED},
    ) as ws:
        ws.send_json(
            {
                "type": "start_session",
                "protocolVersion": 1,
                "ticket": ticket,
                "answerMode": "voice+text",
                "voiceId": "default",
                "speakingSpeed": 1.0,
                "endpointSilenceMs": 800,
                "holdToTalk": False,
                "clientVoiceCapabilities": {"recognition": False, "synthesis": False},
            }
        )
        for _ in range(3):
            _recv_json(ws)
        ws.send_json({"type": "release"})
        notice = _recv_json(ws)
        assert notice == {"type": "notice", "message": "Didn't catch that."}


def test_session_rate_limit(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    tight = IpRateLimiter(limit=2, window_sec=60)
    monkeypatch.setattr("app.main.session_rate_limiter", tight)
    assert client.post("/api/session").status_code == 200
    assert client.post("/api/session").status_code == 200
    limited = client.post("/api/session")
    assert limited.status_code == 429
    assert limited.json()["retryable"] is True
