"""Unit tests for downlink PCM frame headers."""

from __future__ import annotations

import struct

from app.audio_frames import (
    FRAME_HEADER_SIZE,
    chunk_pcm,
    encode_frame,
    turn_number_from_id,
)


def test_turn_number_from_id() -> None:
    assert turn_number_from_id("t_42") == 42


def test_encode_frame_header() -> None:
    pcm = b"\x01\x02\x03\x04"
    frame = encode_frame(9, 2, 3, pcm)
    turn, sentence, sequence = struct.unpack(">IHH", frame[:FRAME_HEADER_SIZE])
    assert (turn, sentence, sequence) == (9, 2, 3)
    assert frame[FRAME_HEADER_SIZE:] == pcm


def test_chunk_pcm_sequences() -> None:
    # 1000 samples → at least two frames at 480 samples/frame
    pcm = b"\x00\x01" * 1000
    frames = chunk_pcm(pcm, turn_number=1, sentence_id=4, samples_per_frame=480)
    assert len(frames) >= 2
    for index, frame in enumerate(frames):
        turn, sentence, sequence = struct.unpack(">IHH", frame[:FRAME_HEADER_SIZE])
        assert turn == 1
        assert sentence == 4
        assert sequence == index
