import { describe, expect, it } from "vitest";
import { HeardTextTracker } from "./heardText";

describe("HeardTextTracker", () => {
  it("includes only sentences whose playback started", () => {
    const tracker = new HeardTextTracker();
    tracker.noteSentence(1, "First sentence.");
    tracker.noteSentence(2, "Second sentence.");
    tracker.noteSentence(3, "Third sentence.");
    tracker.noteStarted(1);
    tracker.noteStarted(2);
    expect(tracker.heardText()).toBe("First sentence. Second sentence.");
  });

  it("returns empty when nothing started", () => {
    const tracker = new HeardTextTracker();
    tracker.noteSentence(1, "Never played.");
    expect(tracker.heardText()).toBe("");
  });
});
