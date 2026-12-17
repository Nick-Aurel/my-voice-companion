import { describe, expect, it, vi } from "vitest";
import { BargeInDetector, INTERRUPT_HOLD_MS } from "./bargeIn";

describe("BargeInDetector", () => {
  it("ducks immediately and restores if speech is under 250 ms", () => {
    let now = 0;
    const onDuck = vi.fn();
    const onRestore = vi.fn();
    const onConfirm = vi.fn();
    const detector = new BargeInDetector({
      now: () => now,
      onDuck,
      onRestore,
      onConfirm,
    });
    detector.start();

    detector.pushLevel(0.2);
    expect(onDuck).toHaveBeenCalledTimes(1);

    now = INTERRUPT_HOLD_MS - 1;
    detector.pushLevel(0);
    expect(onRestore).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("confirms interrupt after 250 ms of sustained speech", () => {
    let now = 0;
    const onDuck = vi.fn();
    const onRestore = vi.fn();
    const onConfirm = vi.fn();
    const detector = new BargeInDetector({
      now: () => now,
      onDuck,
      onRestore,
      onConfirm,
    });
    detector.start();

    detector.pushLevel(0.2);
    now = INTERRUPT_HOLD_MS;
    detector.pushLevel(0.2);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onRestore).not.toHaveBeenCalled();
  });
});
