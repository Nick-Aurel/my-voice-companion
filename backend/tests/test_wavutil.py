"""WAV wrap/unwrap for Whisper uplink and Orpheus downlink."""

from __future__ import annotations

from app.wavutil import pcm16_to_wav, wav_to_pcm


def test_pcm_round_trip() -> None:
    pcm = b"\x00\x01\x02\x03" * 10
    wav = pcm16_to_wav(pcm, sample_rate=16_000)
    out, rate = wav_to_pcm(wav)
    assert rate == 16_000
    assert out == pcm
