"""Minimal WAV helpers for Groq Orpheus (WAV in) and Whisper (WAV up)."""

from __future__ import annotations

import io
import struct
import wave


def pcm16_to_wav(pcm: bytes, *, sample_rate: int = 16_000, channels: int = 1) -> bytes:
    """Wrap raw PCM16 little-endian samples in a WAV container."""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav:
        wav.setnchannels(channels)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(pcm)
    return buf.getvalue()


def wav_to_pcm(wav_bytes: bytes) -> tuple[bytes, int]:
    """
    Strip the WAV header and return (pcm_s16le, sample_rate).
    Raises ValueError if the bytes are not a readable PCM WAV.
    """
    try:
        with wave.open(io.BytesIO(wav_bytes), "rb") as wav:
            channels = wav.getnchannels()
            sample_width = wav.getsampwidth()
            sample_rate = wav.getframerate()
            frames = wav.readframes(wav.getnframes())
    except wave.Error as exc:
        raise ValueError("Not a valid WAV file") from exc

    if sample_width != 2:
        raise ValueError(f"Expected 16-bit PCM WAV, got sample width {sample_width}")
    if channels == 1:
        return frames, sample_rate
    if channels == 2:
        # Downmix stereo to mono by averaging pairs.
        samples = memoryview(frames).cast("h")
        mono = bytearray()
        for i in range(0, len(samples), 2):
            left = samples[i]
            right = samples[i + 1] if i + 1 < len(samples) else left
            avg = int((left + right) / 2)
            mono.extend(struct.pack("<h", avg))
        return bytes(mono), sample_rate
    raise ValueError(f"Unsupported channel count: {channels}")
