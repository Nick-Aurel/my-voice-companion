"""Every transition in docs/design.md section 6.4."""

import pytest

from app.session import InvalidTransition, SessionState, VoiceSession


def test_idle_to_listening_starts_turn() -> None:
    session = VoiceSession()
    turn_id = session.start_listening()
    assert session.state == SessionState.LISTENING
    assert turn_id.startswith("t_")
    assert session.turn_id == turn_id


def test_listening_to_thinking_on_endpoint() -> None:
    session = VoiceSession()
    session.start_listening()
    session.endpoint()
    assert session.state == SessionState.THINKING


def test_thinking_to_speaking_on_first_audio() -> None:
    session = VoiceSession()
    session.start_listening()
    session.endpoint()
    session.first_audio()
    assert session.state == SessionState.SPEAKING


def test_thinking_to_listening_cancels_turn() -> None:
    session = VoiceSession()
    turn_id = session.start_listening()
    session.endpoint()
    session.cancel_while_thinking()
    assert session.state == SessionState.LISTENING
    assert session.is_cancelled(turn_id)
    assert session.turn_id != turn_id


def test_speaking_to_ducked_on_speech() -> None:
    session = VoiceSession()
    session.start_listening()
    session.endpoint()
    session.first_audio()
    session.speech_detected()
    assert session.state == SessionState.DUCKED


def test_ducked_to_speaking_on_restore() -> None:
    """Speech under 250 ms restores volume (DUCKED → SPEAKING)."""
    session = VoiceSession()
    session.start_listening()
    session.endpoint()
    session.first_audio()
    session.speech_detected()
    session.restore()
    assert session.state == SessionState.SPEAKING


def test_ducked_to_listening_on_confirm_interrupt() -> None:
    """Speech 250 ms or more cancels the turn (DUCKED → LISTENING)."""
    session = VoiceSession()
    turn_id = session.start_listening()
    session.endpoint()
    session.first_audio()
    session.speech_detected()
    session.confirm_interrupt()
    assert session.state == SessionState.LISTENING
    assert session.is_cancelled(turn_id)
    assert session.turn_id != turn_id


def test_speaking_to_listening_when_answer_finished() -> None:
    session = VoiceSession()
    session.start_listening()
    session.endpoint()
    session.first_audio()
    session.answer_finished()
    assert session.state == SessionState.LISTENING


def test_listening_to_idle_on_long_silence() -> None:
    session = VoiceSession()
    session.start_listening()
    session.long_silence()
    assert session.state == SessionState.IDLE
    assert session.turn_id is None


def test_thinking_to_error_on_provider_timeout() -> None:
    session = VoiceSession()
    turn_id = session.start_listening()
    session.endpoint()
    session.provider_timeout()
    assert session.state == SessionState.ERROR
    assert session.is_cancelled(turn_id)


def test_error_to_idle_on_retry() -> None:
    session = VoiceSession()
    session.start_listening()
    session.endpoint()
    session.provider_timeout()
    session.retry()
    assert session.state == SessionState.IDLE
    assert session.turn_id is None


def test_cancel_turn_marks_id_without_requiring_transition() -> None:
    session = VoiceSession()
    turn_id = session.start_listening()
    session.cancel_turn(turn_id)
    assert session.is_cancelled(turn_id)
    assert session.state == SessionState.LISTENING


def test_invalid_transition_raises() -> None:
    session = VoiceSession()
    with pytest.raises(InvalidTransition):
        session.endpoint()


def test_happy_path_full_cycle() -> None:
    session = VoiceSession()
    session.start_listening()
    session.endpoint()
    session.first_audio()
    session.answer_finished()
    session.long_silence()
    assert session.state == SessionState.IDLE
