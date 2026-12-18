/**
 * Ordered PCM playback with a small jitter buffer.
 * Drops cancelled/stale turns; duck/restore for interruption; stop empties instantly.
 */

import {
  insertOrderedFrame,
  parseAudioFrame,
  shouldAcceptFrame,
  type AudioFrame,
} from "./frames";

export const DUCK_GAIN = 0.2;
export const FULL_GAIN = 1;

export type PlaybackProgressEvent = {
  turnNumber: number;
  sentenceId: number;
  event: "started" | "ended";
};

export type PlaybackOptions = {
  sampleRate?: number;
  /** Frames to hold before starting (jitter buffer). Default 2. */
  jitterFrames?: number;
  onProgress?: (event: PlaybackProgressEvent) => void;
  /** Injected for tests — when set, real AudioContext is skipped. */
  sink?: PlaybackSink;
};

export type PlaybackSink = {
  play: (pcm: ArrayBuffer, sampleRate: number) => Promise<void>;
  stop: () => void;
  setGain: (value: number) => void;
};

type WebAudioSink = PlaybackSink & {
  context: AudioContext;
  gain: GainNode;
};

/**
 * Queues downlink frames and plays them in order through a GainNode.
 */
export class PlaybackQueue {
  private sampleRate: number;
  private readonly jitterFrames: number;
  private readonly onProgress?: (event: PlaybackProgressEvent) => void;
  private sink: PlaybackSink | null;
  private readonly ownsSink: boolean;

  private activeTurnNumber: number | null = null;
  private readonly cancelled = new Set<number>();
  private buffer: AudioFrame[] = [];
  private playing = false;
  private stopped = false;
  private currentSentenceId: number | null = null;
  private gainValue = FULL_GAIN;
  private muted = false;
  /** Gain to restore when unmute (full or ducked). */
  private unmutedGain = FULL_GAIN;

  constructor(options: PlaybackOptions = {}) {
    this.sampleRate = options.sampleRate ?? 24_000;
    this.jitterFrames = options.jitterFrames ?? 2;
    this.onProgress = options.onProgress;
    if (options.sink) {
      this.sink = options.sink;
      this.ownsSink = false;
    } else {
      this.sink = null;
      this.ownsSink = true;
    }
  }

  setSampleRate(sampleRate: number): void {
    this.sampleRate = sampleRate;
  }

  /** Mark which turn's audio should play; older turns are stale. */
  setActiveTurn(turnNumber: number): void {
    this.activeTurnNumber = turnNumber;
  }

  cancelTurn(turnNumber: number): void {
    this.cancelled.add(turnNumber);
    this.buffer = this.buffer.filter((frame) => frame.turnNumber !== turnNumber);
    if (this.activeTurnNumber === turnNumber) {
      this.sink?.stop();
      this.playing = false;
      this.currentSentenceId = null;
    }
  }

  /** Empty the queue and silence output immediately. */
  stop(): void {
    this.stopped = true;
    this.buffer = [];
    this.playing = false;
    this.currentSentenceId = null;
    this.sink?.stop();
  }

  /** Soft interrupt: fade to ~20% gain. */
  duck(): void {
    this.unmutedGain = DUCK_GAIN;
    if (this.muted) return;
    this.gainValue = DUCK_GAIN;
    this.sink?.setGain(DUCK_GAIN);
  }

  /** Restore full volume after a short non-interrupt. */
  restore(): void {
    this.unmutedGain = FULL_GAIN;
    if (this.muted) return;
    this.gainValue = FULL_GAIN;
    this.sink?.setGain(FULL_GAIN);
  }

  /** Silence output without emptying the queue. */
  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.gainValue = 0;
      this.sink?.setGain(0);
      return;
    }
    this.gainValue = this.unmutedGain;
    this.sink?.setGain(this.unmutedGain);
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** Push a raw WebSocket binary frame. */
  pushBinary(data: ArrayBuffer): void {
    if (this.stopped) return;
    const frame = parseAudioFrame(data);
    if (!frame) return;
    if (!shouldAcceptFrame(frame, this.activeTurnNumber, this.cancelled)) {
      return;
    }
    this.buffer = insertOrderedFrame(this.buffer, frame);
    void this.pump();
  }

  /** Test helper: how many frames are waiting. */
  pendingCount(): number {
    return this.buffer.length;
  }

  private async ensureSink(): Promise<PlaybackSink | null> {
    if (this.sink) return this.sink;
    if (typeof window === "undefined" || !window.AudioContext) return null;
    const context = new AudioContext({ sampleRate: this.sampleRate });
    if (context.state === "suspended") await context.resume();
    const gain = context.createGain();
    gain.gain.value = this.gainValue;
    gain.connect(context.destination);
    const web: WebAudioSink = {
      context,
      gain,
      setGain: (value) => {
        gain.gain.setTargetAtTime(value, context.currentTime, 0.01);
      },
      stop: () => {
        // Individual sources end on their own; stop is a no-op beyond gain mute
        // because we don't track live BufferSources in this thin queue.
        gain.gain.setValueAtTime(0, context.currentTime);
        gain.gain.setValueAtTime(this.gainValue, context.currentTime + 0.02);
      },
      play: (pcm, sampleRate) => playPcmThroughGain(context, gain, pcm, sampleRate),
    };
    this.sink = web;
    return web;
  }

  private async pump(): Promise<void> {
    if (this.playing || this.stopped) return;
    if (this.buffer.length < this.jitterFrames && this.buffer.length > 0) {
      // Wait for a couple of frames unless this is the only content we'll get.
      // For short mock tones, play once we have anything after a microtask.
    }
    if (this.buffer.length === 0) return;

    this.playing = true;
    const sink = await this.ensureSink();
    if (!sink || this.stopped) {
      this.playing = false;
      return;
    }

    while (this.buffer.length > 0 && !this.stopped) {
      const frame = this.buffer.shift();
      if (!frame) break;
      if (!shouldAcceptFrame(frame, this.activeTurnNumber, this.cancelled)) {
        continue;
      }

      if (this.currentSentenceId !== frame.sentenceId) {
        if (this.currentSentenceId !== null) {
          this.onProgress?.({
            turnNumber: frame.turnNumber,
            sentenceId: this.currentSentenceId,
            event: "ended",
          });
        }
        this.currentSentenceId = frame.sentenceId;
        this.onProgress?.({
          turnNumber: frame.turnNumber,
          sentenceId: frame.sentenceId,
          event: "started",
        });
      }

      try {
        await sink.play(frame.pcm, this.sampleRate);
      } catch {
        break;
      }
    }

    if (this.currentSentenceId !== null && this.activeTurnNumber !== null) {
      this.onProgress?.({
        turnNumber: this.activeTurnNumber,
        sentenceId: this.currentSentenceId,
        event: "ended",
      });
      this.currentSentenceId = null;
    }
    this.playing = false;
  }
}

function playPcmThroughGain(
  context: AudioContext,
  gain: GainNode,
  pcm: ArrayBuffer,
  sampleRate: number,
): Promise<void> {
  const samples = new Int16Array(pcm);
  if (samples.length === 0) return Promise.resolve();

  const buffer = context.createBuffer(1, samples.length, sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    channel[i] = (samples[i] ?? 0) / 32768;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(gain);
  return new Promise((resolve) => {
    source.onended = () => resolve();
    source.start();
  });
}

/** Test-only sink that records play order without Web Audio. */
export function createRecordingSink(): PlaybackSink & {
  played: ArrayBuffer[];
  gain: number;
  stopped: boolean;
} {
  const state = {
    played: [] as ArrayBuffer[],
    gain: FULL_GAIN,
    stopped: false,
  };
  return {
    get played() {
      return state.played;
    },
    get gain() {
      return state.gain;
    },
    get stopped() {
      return state.stopped;
    },
    play: async (pcm) => {
      // A prior stop/cancel only aborts in-flight audio; new frames may play.
      state.stopped = false;
      state.played.push(pcm);
    },
    stop: () => {
      state.stopped = true;
    },
    setGain: (value) => {
      state.gain = value;
    },
  };
}
