"""Sentence chunker and Orpheus 200-char splitter."""

from __future__ import annotations

from app.chunker import SentenceChunker, split_complete_sentences, split_mouth_text


def test_does_not_split_abbreviations_or_decimals() -> None:
    sentences, rest = split_complete_sentences("Dr. Smith saw 3.5 mg. Next.")
    assert sentences == ["Dr. Smith saw 3.5 mg.", "Next."]
    assert rest == ""
    # The period in 3.5 and after Dr did not create false splits.
    assert not any(s == "Dr." for s in sentences)


def test_chunker_first_sentence_alone_then_rest_batched() -> None:
    chunker = SentenceChunker()
    assert chunker.push("Hello there. ") == ["Hello there."]
    assert chunker.push("More words. ") == []
    assert chunker.push("And again.") == []
    assert chunker.finish() == ["More words. And again."]


def test_chunker_single_sentence_stream() -> None:
    chunker = SentenceChunker()
    assert chunker.push("Only one") == []
    assert chunker.finish() == ["Only one"]


def test_split_mouth_text_under_limit() -> None:
    assert split_mouth_text("short", max_chars=200) == ["short"]


def test_split_mouth_text_over_200_chars() -> None:
    first = "A" * 120 + "."
    second = "B" * 120 + "."
    text = f"{first} {second}"
    parts = split_mouth_text(text, max_chars=200)
    assert len(parts) >= 2
    assert all(len(part) <= 200 for part in parts)
    assert first[:20] in parts[0]
    assert "B" in parts[-1]
