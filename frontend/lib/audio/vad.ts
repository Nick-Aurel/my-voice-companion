/**
 * End-of-turn detection from a level signal and optional hold-to-talk release.
 * Silence length comes from settings: Short 500 / Normal 800 / Long 1200.
 */

export const ENDPOINT_SILENCE_MS = {
  short: 500,
  normal: 800,
  long: 1200,
} as const;

export type EndpointSilenceMs =
  (typeof ENDPOINT_SILENCE_MS)[keyof typeof ENDPOINT_SILENCE_MS];

/** RMS below this counts as silence (PCM16 normalized 0–1). */
export const DEFAULT_SILENCE_LEVEL = 0.02;

export type EndpointVadOptions = {
  endpointSilenceMs?: number;
  holdToTalk?: boolean;
  silenceLevel?: number;
  /** Injectable clock for tests. */
  now?: () => number;
  onEndpoint: () => void;
};

/**
 * Tracks mic level over time. In free-talk mode, fires onEndpoint after
 * endpointSilenceMs of continuous silence once speech was heard.
 * In hold-to-talk mode, only release() ends the turn.
 */
export class EndpointVad {
  private readonly endpointSilenceMs: number;
  private readonly holdToTalk: boolean;
  private readonly silenceLevel: number;
  private readonly now: () => number;
  private readonly onEndpoint: () => void;

  private armed = false;
  private heardSpeech = false;
  private silenceStartedAt: number | null = null;
  private ended = false;

  constructor(options: EndpointVadOptions) {
    this.endpointSilenceMs = options.endpointSilenceMs ?? ENDPOINT_SILENCE_MS.normal;
    this.holdToTalk = options.holdToTalk ?? false;
    this.silenceLevel = options.silenceLevel ?? DEFAULT_SILENCE_LEVEL;
    this.now = options.now ?? (() => Date.now());
    this.onEndpoint = options.onEndpoint;
  }

  /** Begin watching levels for this user turn. */
  start(): void {
    this.armed = true;
    this.heardSpeech = false;
    this.silenceStartedAt = null;
    this.ended = false;
  }

  /** Feed a 0–1 level sample (e.g. RMS of the latest PCM chunk). */
  pushLevel(level: number): void {
    if (!this.armed || this.ended || this.holdToTalk) return;

    const speaking = level >= this.silenceLevel;
    if (speaking) {
      this.heardSpeech = true;
      this.silenceStartedAt = null;
      return;
    }

    if (!this.heardSpeech) return;

    const t = this.now();
    if (this.silenceStartedAt === null) {
      this.silenceStartedAt = t;
      return;
    }
    if (t - this.silenceStartedAt >= this.endpointSilenceMs) {
      this.fire();
    }
  }

  /**
   * Hold-to-talk: user released the button.
   * Free-talk: optional manual stop (same as silence endpoint).
   */
  release(): void {
    if (!this.armed || this.ended) return;
    this.fire();
  }

  private fire(): void {
    if (this.ended) return;
    this.ended = true;
    this.armed = false;
    this.onEndpoint();
  }
}
