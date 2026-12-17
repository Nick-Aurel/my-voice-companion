/**
 * Fade-then-confirm interruption while the companion is speaking (design 6.3).
 * Speech ducks playback immediately; ≥250 ms above a raised threshold confirms.
 */

export const INTERRUPT_HOLD_MS = 250;

/** Raised threshold so echo/coughs are less likely to confirm. */
export const BARGE_IN_LEVEL = 0.08;

export type BargeInOptions = {
  holdMs?: number;
  speechLevel?: number;
  now?: () => number;
  onDuck: () => void;
  onRestore: () => void;
  onConfirm: () => void;
};

export class BargeInDetector {
  private readonly holdMs: number;
  private readonly speechLevel: number;
  private readonly now: () => number;
  private readonly onDuck: () => void;
  private readonly onRestore: () => void;
  private readonly onConfirm: () => void;

  private armed = false;
  private ducked = false;
  private speechStartedAt: number | null = null;
  private confirmed = false;

  constructor(options: BargeInOptions) {
    this.holdMs = options.holdMs ?? INTERRUPT_HOLD_MS;
    this.speechLevel = options.speechLevel ?? BARGE_IN_LEVEL;
    this.now = options.now ?? (() => Date.now());
    this.onDuck = options.onDuck;
    this.onRestore = options.onRestore;
    this.onConfirm = options.onConfirm;
  }

  start(): void {
    this.armed = true;
    this.ducked = false;
    this.speechStartedAt = null;
    this.confirmed = false;
  }

  stop(): void {
    this.armed = false;
    this.ducked = false;
    this.speechStartedAt = null;
  }

  pushLevel(level: number): void {
    if (!this.armed || this.confirmed) return;

    const speaking = level >= this.speechLevel;
    if (speaking) {
      if (!this.ducked) {
        this.ducked = true;
        this.speechStartedAt = this.now();
        this.onDuck();
        return;
      }
      const started = this.speechStartedAt ?? this.now();
      if (this.now() - started >= this.holdMs) {
        this.confirmed = true;
        this.armed = false;
        this.onConfirm();
      }
      return;
    }

    // Silence while ducked but under the hold window → restore.
    if (this.ducked && !this.confirmed) {
      this.ducked = false;
      this.speechStartedAt = null;
      this.onRestore();
    }
  }
}
