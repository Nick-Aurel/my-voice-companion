import { describe, expect, it } from "vitest";
import {
  encodeAudioFrame,
  insertOrderedFrame,
  parseAudioFrame,
  shouldAcceptFrame,
  turnNumberFromId,
  type AudioFrame,
} from "./frames";

function frame(
  turnNumber: number,
  sentenceId: number,
  sequence: number,
): AudioFrame {
  return {
    turnNumber,
    sentenceId,
    sequence,
    pcm: new Uint8Array([1, 2]).buffer,
  };
}

describe("audio frames", () => {
  it("round-trips header fields", () => {
    const pcm = new Uint8Array([10, 20, 30, 40]).buffer;
    const encoded = encodeAudioFrame(42, 3, 7, pcm);
    const parsed = parseAudioFrame(encoded);
    expect(parsed).toEqual({
      turnNumber: 42,
      sentenceId: 3,
      sequence: 7,
      pcm: expect.any(ArrayBuffer),
    });
    expect(new Uint8Array(parsed!.pcm)).toEqual(new Uint8Array([10, 20, 30, 40]));
  });

  it("maps t_N turn ids to numbers", () => {
    expect(turnNumberFromId("t_12")).toBe(12);
  });

  it("drops cancelled and stale turns", () => {
    const cancelled = new Set([1]);
    expect(shouldAcceptFrame(frame(1, 1, 0), 1, cancelled)).toBe(false);
    expect(shouldAcceptFrame(frame(2, 1, 0), 1, cancelled)).toBe(false);
    expect(shouldAcceptFrame(frame(3, 1, 0), 3, cancelled)).toBe(true);
  });

  it("orders frames by sentence then sequence", () => {
    let queue: AudioFrame[] = [];
    queue = insertOrderedFrame(queue, frame(1, 2, 0));
    queue = insertOrderedFrame(queue, frame(1, 1, 1));
    queue = insertOrderedFrame(queue, frame(1, 1, 0));
    queue = insertOrderedFrame(queue, frame(1, 1, 0)); // duplicate
    expect(queue.map((item) => [item.sentenceId, item.sequence])).toEqual([
      [1, 0],
      [1, 1],
      [2, 0],
    ]);
  });
});
