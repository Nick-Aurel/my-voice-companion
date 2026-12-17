"""Voice session state machine and turn cancellation.

States and edges match docs/design.md section 6.4. One state at a time;
every turn has a turn_id that cancel_turn marks so brain/mouth/playback
can stop together.
"""

from __future__ import annotations

from enum import Enum
import itertools
import threading


class SessionState(str, Enum):
    IDLE = "idle"
    LISTENING = "listening"
    THINKING = "thinking"
    SPEAKING = "speaking"
    DUCKED = "ducked"
    ERROR = "error"


class InvalidTransition(Exception):
    """Raised when an event is not allowed from the current state."""

    def __init__(self, current: SessionState, event: str) -> None:
        self.current = current
        self.event = event
        super().__init__(f"Cannot handle '{event}' while in {current.value}")


# (from_state, event_name) -> to_state
_TRANSITIONS: dict[tuple[SessionState, str], SessionState] = {
    (SessionState.IDLE, "start_listening"): SessionState.LISTENING,
    (SessionState.LISTENING, "endpoint"): SessionState.THINKING,
    (SessionState.THINKING, "first_audio"): SessionState.SPEAKING,
    (SessionState.THINKING, "cancel"): SessionState.LISTENING,
    (SessionState.SPEAKING, "speech_detected"): SessionState.DUCKED,
    (SessionState.DUCKED, "restore"): SessionState.SPEAKING,
    (SessionState.DUCKED, "confirm_interrupt"): SessionState.LISTENING,
    (SessionState.SPEAKING, "answer_finished"): SessionState.LISTENING,
    (SessionState.LISTENING, "long_silence"): SessionState.IDLE,
    (SessionState.THINKING, "provider_timeout"): SessionState.ERROR,
    (SessionState.ERROR, "retry"): SessionState.IDLE,
}

_TURN_COUNTER = itertools.count(1)
_TURN_LOCK = threading.Lock()


def _next_turn_id() -> str:
    with _TURN_LOCK:
        return f"t_{next(_TURN_COUNTER)}"


class VoiceSession:
    """Per-connection voice turn manager (no WebSocket wiring yet)."""

    def __init__(self) -> None:
        self.state = SessionState.IDLE
        self.turn_id: str | None = None
        self._cancelled: set[str] = set()

    def is_cancelled(self, turn_id: str) -> bool:
        return turn_id in self._cancelled

    def cancel_turn(self, turn_id: str) -> None:
        """Mark a turn cancelled everywhere (brain stream, mouth queue, playback)."""
        self._cancelled.add(turn_id)

    def _transition(self, event: str) -> SessionState:
        key = (self.state, event)
        if key not in _TRANSITIONS:
            raise InvalidTransition(self.state, event)
        self.state = _TRANSITIONS[key]
        return self.state

    def start_listening(self) -> str:
        """IDLE → LISTENING. Starts a new turn."""
        self._transition("start_listening")
        self.turn_id = _next_turn_id()
        return self.turn_id

    def endpoint(self) -> SessionState:
        """LISTENING → THINKING (pause length reached or hold released)."""
        return self._transition("endpoint")

    def first_audio(self) -> SessionState:
        """THINKING → SPEAKING when the first audio plays."""
        return self._transition("first_audio")

    def cancel_while_thinking(self) -> SessionState:
        """THINKING → LISTENING; cancels the current turn."""
        if self.turn_id is not None:
            self.cancel_turn(self.turn_id)
        self._transition("cancel")
        self.turn_id = _next_turn_id()
        return self.state

    def speech_detected(self) -> SessionState:
        """SPEAKING → DUCKED (fade to 20%)."""
        return self._transition("speech_detected")

    def restore(self) -> SessionState:
        """DUCKED → SPEAKING when speech was under 250 ms."""
        return self._transition("restore")

    def confirm_interrupt(self) -> SessionState:
        """DUCKED → LISTENING when speech lasts 250 ms or more; cancels the turn."""
        if self.turn_id is not None:
            self.cancel_turn(self.turn_id)
        self._transition("confirm_interrupt")
        self.turn_id = _next_turn_id()
        return self.state

    def answer_finished(self) -> SessionState:
        """SPEAKING → LISTENING when the answer finishes."""
        self._transition("answer_finished")
        self.turn_id = _next_turn_id()
        return self.state

    def long_silence(self) -> SessionState:
        """LISTENING → IDLE."""
        self._transition("long_silence")
        self.turn_id = None
        return self.state

    def provider_timeout(self) -> SessionState:
        """THINKING → ERROR when a provider hangs."""
        if self.turn_id is not None:
            self.cancel_turn(self.turn_id)
        return self._transition("provider_timeout")

    def retry(self) -> SessionState:
        """ERROR → IDLE."""
        self._transition("retry")
        self.turn_id = None
        return self.state
