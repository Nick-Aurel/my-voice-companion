"""Binary downlink audio frames: fixed header + PCM (design.md 6.5)."""

from __future__ import annotations

import struct

# big-endian: turnNumber u32, sentenceId u16, sequence u16
FRAME_HEADER_FORMAT = ">IHH"
FRAME_HEADER_SIZE = struct.calcsize(FRAME_HEADER_FORMAT)
# ~20 ms of 24 kHz mono PCM16
DEFAULT_FRAME_SAMPLES = 480


def turn_number_from_id(turn_id: str) -> int:
    """Map protocol turn id (t_12) to a numeric turn number for frame headers."""
    if turn_id.startswith("t_"):
        suffix = turn_id[2:]
        if suffix.isdigit():
            return int(suffix)
    # Stable fallback for non-standard ids in tests.
    return abs(hash(turn_id)) % (2**31)


def encode_frame(
    turn_number: int,
    sentence_id: int,
    sequence: int,
    pcm: bytes,
) -> bytes:
    header = struct.pack(
        FRAME_HEADER_FORMAT,
        turn_number & 0xFFFFFFFF,
        sentence_id & 0xFFFF,
        sequence & 0xFFFF,
    )
    return header + pcm


def chunk_pcm(
    pcm: bytes,
    *,
    turn_number: int,
    sentence_id: int,
    samples_per_frame: int = DEFAULT_FRAME_SAMPLES,
) -> list[bytes]:
    """Split PCM into sequenced frames with headers."""
    bytes_per_frame = samples_per_frame * 2  # s16le
    frames: list[bytes] = []
    sequence = 0
    offset = 0
    while offset < len(pcm):
        chunk = pcm[offset : offset + bytes_per_frame]
        frames.append(encode_frame(turn_number, sentence_id, sequence, chunk))
        sequence += 1
        offset += bytes_per_frame
    return frames
