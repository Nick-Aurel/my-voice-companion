/** Pause before the first word, so the thinking indicator has a beat. */
export const THINK_MS = 600;

/** Gap between words while an answer is streaming. */
export const WORD_GAP_MS = 40;

export const CANNED_ANSWER =
  "Here is a quiet place to think. Tell me the decision, the worry, or the idea, and we can walk through it one piece at a time.";

/**
 * Streams a canned answer one word at a time.
 * Waits THINK_MS, then yields each word about WORD_GAP_MS apart.
 * An aborted signal ends the stream with an AbortError.
 */
export async function* fakeBrain(
  signal: AbortSignal,
): AsyncGenerator<string, void, void> {
  await delay(THINK_MS, signal);
  const words = CANNED_ANSWER.split(/\s+/).filter(Boolean);
  for (let index = 0; index < words.length; index++) {
    throwIfAborted(signal);
    const word = words[index];
    if (!word) continue;
    yield index === 0 ? word : ` ${word}`;
    if (index < words.length - 1) {
      await delay(WORD_GAP_MS, signal);
    }
  }
}

function throwIfAborted(signal: AbortSignal) {
  if (signal.aborted) throw abortError(signal);
}

function delay(ms: number, signal: AbortSignal): Promise<void> {
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(finish, ms);
    function finish() {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }
    function onAbort() {
      clearTimeout(timer);
      reject(abortError(signal));
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function abortError(signal: AbortSignal): Error {
  if (signal.reason instanceof Error) return signal.reason;
  return new DOMException("The answer was stopped.", "AbortError");
}
