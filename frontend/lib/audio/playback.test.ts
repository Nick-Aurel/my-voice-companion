import { describe, expect, it, vi } from "vitest";
import { encodeAudioFrame } from "./frames";
import {
  createRecordingSink,
  DUCK_GAIN,
  PlaybackQueue,
} from "./playback";

function pcm(byte: number): ArrayBuffer {
  return new Uint8Array([byte, 0]).buffer;
}

describe("PlaybackQueue", () => {
  it("plays frames in sentence/sequence order", async () => {
    const sink = createRecordingSink();
    const queue = new PlaybackQueue({ sink, jitterFrames: 1 });
    queue.setActiveTurn(5);

    queue.pushBinary(encodeAudioFrame(5, 2, 0, pcm(2)));
    queue.pushBinary(encodeAudioFrame(5, 1, 1, pcm(11)));
    queue.pushBinary(encodeAudioFrame(5, 1, 0, pcm(10)));

    // Allow the async pump to drain.
    await vi.waitFor(() => expect(sink.played.length).toBe(3));
    expect([...sink.played].map((buf) => new Uint8Array(buf)[0])).toEqual([
      10, 11, 2,
    ]);
  });

  it("drops frames from cancelled and stale turns", async () => {
    const sink = createRecordingSink();
    const queue = new PlaybackQueue({ sink, jitterFrames: 1 });
    queue.setActiveTurn(2);

    queue.pushBinary(encodeAudioFrame(1, 1, 0, pcm(1))); // stale
    queue.cancelTurn(2);
    queue.pushBinary(encodeAudioFrame(2, 1, 0, pcm(2))); // cancelled
    queue.setActiveTurn(3);
    queue.pushBinary(encodeAudioFrame(3, 1, 0, pcm(3)));

    await vi.waitFor(() => expect(sink.played.length).toBe(1));
    expect(new Uint8Array(sink.played[0]!)[0]).toBe(3);
  });

  it("stop empties pending frames and silences the sink", async () => {
    const sink = createRecordingSink();
    const queue = new PlaybackQueue({ sink, jitterFrames: 10 });
    queue.setActiveTurn(1);
    queue.pushBinary(encodeAudioFrame(1, 1, 0, pcm(1)));
    queue.pushBinary(encodeAudioFrame(1, 1, 1, pcm(2)));
    expect(queue.pendingCount()).toBe(2);

    queue.stop();
    expect(queue.pendingCount()).toBe(0);
    expect(sink.stopped).toBe(true);
    queue.pushBinary(encodeAudioFrame(1, 1, 2, pcm(3)));
    expect(queue.pendingCount()).toBe(0);
    expect(sink.played.length).toBe(0);
  });

  it("duck and restore change gain", () => {
    const sink = createRecordingSink();
    const queue = new PlaybackQueue({ sink });
    queue.duck();
    expect(sink.gain).toBe(DUCK_GAIN);
    queue.restore();
    expect(sink.gain).toBe(1);
  });

  it("mute silences gain and unmute restores duck or full", () => {
    const sink = createRecordingSink();
    const queue = new PlaybackQueue({ sink });
    queue.setMuted(true);
    expect(queue.isMuted()).toBe(true);
    expect(sink.gain).toBe(0);
    queue.duck();
    expect(sink.gain).toBe(0);
    queue.setMuted(false);
    expect(sink.gain).toBe(DUCK_GAIN);
    queue.restore();
    expect(sink.gain).toBe(1);
  });

  it("emits playback_progress started/ended per sentence", async () => {
    const sink = createRecordingSink();
    const progress: Array<{ sentenceId: number; event: string }> = [];
    const queue = new PlaybackQueue({
      sink,
      jitterFrames: 1,
      onProgress: (event) => {
        progress.push({ sentenceId: event.sentenceId, event: event.event });
      },
    });
    queue.setActiveTurn(1);
    queue.pushBinary(encodeAudioFrame(1, 1, 0, pcm(1)));
    queue.pushBinary(encodeAudioFrame(1, 2, 0, pcm(2)));
    await vi.waitFor(() => expect(sink.played.length).toBe(2));
    expect(progress).toEqual([
      { sentenceId: 1, event: "started" },
      { sentenceId: 1, event: "ended" },
      { sentenceId: 2, event: "started" },
      { sentenceId: 2, event: "ended" },
    ]);
  });
});
