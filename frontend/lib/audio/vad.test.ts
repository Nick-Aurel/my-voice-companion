import { describe, expect, it, vi } from "vitest";
import { EndpointVad, ENDPOINT_SILENCE_MS } from "./vad";

describe("EndpointVad", () => {
  it("ends the turn after endpointSilenceMs of silence once speech was heard", () => {
    let now = 1_000;
    const onEndpoint = vi.fn();
    const vad = new EndpointVad({
      endpointSilenceMs: ENDPOINT_SILENCE_MS.normal,
      holdToTalk: false,
      now: () => now,
      onEndpoint,
    });
    vad.start();

    vad.pushLevel(0.5);
    expect(onEndpoint).not.toHaveBeenCalled();

    now = 1_200;
    vad.pushLevel(0.001);
    expect(onEndpoint).not.toHaveBeenCalled();

    now = 1_200 + 799;
    vad.pushLevel(0.001);
    expect(onEndpoint).not.toHaveBeenCalled();

    now = 1_200 + 800;
    vad.pushLevel(0.001);
    expect(onEndpoint).toHaveBeenCalledTimes(1);
  });

  it("does not end on silence before any speech", () => {
    let now = 0;
    const onEndpoint = vi.fn();
    const vad = new EndpointVad({
      endpointSilenceMs: 500,
      now: () => now,
      onEndpoint,
    });
    vad.start();

    now = 2_000;
    vad.pushLevel(0);
    expect(onEndpoint).not.toHaveBeenCalled();
  });

  it("resets the silence timer when speech resumes", () => {
    let now = 0;
    const onEndpoint = vi.fn();
    const vad = new EndpointVad({
      endpointSilenceMs: 800,
      now: () => now,
      onEndpoint,
    });
    vad.start();

    vad.pushLevel(0.4);
    now = 100;
    vad.pushLevel(0);
    now = 500;
    vad.pushLevel(0.4);
    now = 1_200;
    vad.pushLevel(0);
    expect(onEndpoint).not.toHaveBeenCalled();

    now = 1_200 + 800;
    vad.pushLevel(0);
    expect(onEndpoint).toHaveBeenCalledTimes(1);
  });

  it("ignores silence in hold-to-talk mode and ends only on release", () => {
    let now = 0;
    const onEndpoint = vi.fn();
    const vad = new EndpointVad({
      endpointSilenceMs: 500,
      holdToTalk: true,
      now: () => now,
      onEndpoint,
    });
    vad.start();

    vad.pushLevel(0.5);
    now = 5_000;
    vad.pushLevel(0);
    expect(onEndpoint).not.toHaveBeenCalled();

    vad.release();
    expect(onEndpoint).toHaveBeenCalledTimes(1);
  });

  it("uses Short / Long pause lengths", () => {
    let now = 0;
    const shortEnd = vi.fn();
    const shortVad = new EndpointVad({
      endpointSilenceMs: ENDPOINT_SILENCE_MS.short,
      now: () => now,
      onEndpoint: shortEnd,
    });
    shortVad.start();
    shortVad.pushLevel(0.3);
    now = 100;
    shortVad.pushLevel(0); // silence starts
    now = 100 + 499;
    shortVad.pushLevel(0);
    expect(shortEnd).not.toHaveBeenCalled();
    now = 100 + 500;
    shortVad.pushLevel(0);
    expect(shortEnd).toHaveBeenCalledTimes(1);

    now = 0;
    const longEnd = vi.fn();
    const longVad = new EndpointVad({
      endpointSilenceMs: ENDPOINT_SILENCE_MS.long,
      now: () => now,
      onEndpoint: longEnd,
    });
    longVad.start();
    longVad.pushLevel(0.3);
    now = 50;
    longVad.pushLevel(0);
    now = 50 + 1_199;
    longVad.pushLevel(0);
    expect(longEnd).not.toHaveBeenCalled();
    now = 50 + 1_200;
    longVad.pushLevel(0);
    expect(longEnd).toHaveBeenCalledTimes(1);
  });

  it("fires only once", () => {
    const onEndpoint = vi.fn();
    const vad = new EndpointVad({ onEndpoint });
    vad.start();
    vad.release();
    vad.release();
    vad.pushLevel(0);
    expect(onEndpoint).toHaveBeenCalledTimes(1);
  });
});
