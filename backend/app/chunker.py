"""Token stream → sentences; first sentence alone, then the rest batched (3.6.1)."""

from __future__ import annotations

import re

# Abbreviations / decimals that look like sentence ends but aren't.
_ABBREV = re.compile(
    r"(?:^|[\s(\[])(?:"
    r"Mr|Mrs|Ms|Dr|Prof|Sr|Jr|vs|etc|e\.g|i\.e|U\.S|U\.K|St"
    r")\.$",
    re.IGNORECASE,
)
_DECIMAL = re.compile(r"\d\.$")
_SENT_END = re.compile(r"([.!?]+)(\s+|$)")


def _safe_to_split(before: str) -> bool:
    """False when the period is likely part of an abbreviation or decimal."""
    if _ABBREV.search(before):
        return False
    if _DECIMAL.search(before):
        return False
    return True


def split_complete_sentences(buffer: str) -> tuple[list[str], str]:
    """Return finished sentences and the unfinished remainder."""
    sentences: list[str] = []
    start = 0
    for match in _SENT_END.finditer(buffer):
        end = match.end(1)
        chunk = buffer[start:end]
        before = buffer[start : match.start(1) + 1]
        if not _safe_to_split(before.rstrip()):
            continue
        text = chunk.strip()
        if text:
            sentences.append(text)
        start = match.end()
    return sentences, buffer[start:]


def split_mouth_text(text: str, max_chars: int = 200) -> list[str]:
    """
    Split mouth input so no piece exceeds max_chars (Orpheus ~200 cap).
    Prefer splitting on sentence ends, then spaces.
    """
    text = text.strip()
    if not text:
        return []
    if len(text) <= max_chars:
        return [text]

    parts: list[str] = []
    remaining = text
    while remaining:
        if len(remaining) <= max_chars:
            parts.append(remaining.strip())
            break
        window = remaining[:max_chars]
        # Prefer last sentence end in the window.
        cut = max(window.rfind(". "), window.rfind("! "), window.rfind("? "))
        if cut >= max_chars // 3:
            cut = cut + 1
        else:
            cut = window.rfind(" ")
            if cut < max_chars // 3:
                cut = max_chars
        piece = remaining[:cut].strip()
        if piece:
            parts.append(piece)
        remaining = remaining[cut:].lstrip()
    return [part for part in parts if part]


class SentenceChunker:
    """
    Feeds token deltas and emits mouth batches:
    - first completed sentence alone (fast first audio)
    - after the stream ends, one batch of the remaining sentences
    """

    def __init__(self) -> None:
        self._buffer = ""
        self._first_sent = False
        self._pending: list[str] = []

    def push(self, delta: str) -> list[str]:
        """Return mouth batches ready to speak now (usually 0 or 1)."""
        self._buffer += delta
        complete, self._buffer = split_complete_sentences(self._buffer)
        if not complete:
            return []

        out: list[str] = []
        if not self._first_sent:
            self._first_sent = True
            out.append(complete[0])
            self._pending.extend(complete[1:])
        else:
            self._pending.extend(complete)
        return out

    def finish(self) -> list[str]:
        """Flush remainder: trailing text + batched sentences after the first."""
        trailing = self._buffer.strip()
        self._buffer = ""
        batches: list[str] = []

        if not self._first_sent:
            if trailing:
                batches.append(trailing)
            elif self._pending:
                batches.append(self._pending[0])
                rest = self._pending[1:]
                if rest:
                    batches.append(" ".join(rest))
            self._pending = []
            return batches

        if trailing:
            self._pending.append(trailing)
        if self._pending:
            batches.append(" ".join(self._pending))
            self._pending = []
        return batches
