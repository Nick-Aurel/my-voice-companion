/**
 * Mic capture: permission, AudioWorklet downsample to 16 kHz mono PCM16,
 * 20–100 ms chunks, and a live level for the meter.
 */

export const MIC_PERMISSION_EXPLAIN =
  "This app needs the microphone so you can talk instead of type.";

export const MIC_DENIED_MESSAGE =
  "Microphone access is needed for voice. You can still type.";

export type CaptureHandlers = {
  onChunk: (pcm: ArrayBuffer, level: number) => void;
  onLevel?: (level: number) => void;
  onError?: (message: string) => void;
};

export type MicCapture = {
  start: () => Promise<void>;
  stop: () => void;
  readonly active: boolean;
};

type CaptureDeps = {
  getUserMedia?: typeof navigator.mediaDevices.getUserMedia;
  AudioContextImpl?: typeof AudioContext;
  workletUrl?: string;
};

/**
 * Ask for the mic once with a plain explanation, then stream PCM16 chunks.
 */
export function createMicCapture(
  handlers: CaptureHandlers,
  deps: CaptureDeps = {},
): MicCapture {
  let audioContext: AudioContext | null = null;
  let mediaStream: MediaStream | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let workletNode: AudioWorkletNode | null = null;
  let active = false;

  async function start(): Promise<void> {
    if (active) return;

    const getUserMedia =
      deps.getUserMedia ??
      (typeof navigator !== "undefined"
        ? navigator.mediaDevices?.getUserMedia.bind(navigator.mediaDevices)
        : undefined);
    if (!getUserMedia) {
      handlers.onError?.(MIC_DENIED_MESSAGE);
      throw new Error(MIC_DENIED_MESSAGE);
    }

    try {
      mediaStream = await getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch {
      handlers.onError?.(MIC_DENIED_MESSAGE);
      throw new Error(MIC_DENIED_MESSAGE);
    }

    const AudioContextImpl =
      deps.AudioContextImpl ??
      (typeof window !== "undefined" ? window.AudioContext : undefined);
    if (!AudioContextImpl) {
      stopTracks();
      handlers.onError?.("Voice capture is not supported here. You can still type.");
      throw new Error("AudioContext unavailable");
    }

    audioContext = new AudioContextImpl();
    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }

    const workletUrl = deps.workletUrl ?? "/audio/pcm16-worklet.js";
    try {
      await audioContext.audioWorklet.addModule(workletUrl);
    } catch {
      stop();
      handlers.onError?.("Could not start the microphone. You can still type.");
      throw new Error("AudioWorklet failed");
    }

    sourceNode = audioContext.createMediaStreamSource(mediaStream);
    workletNode = new AudioWorkletNode(audioContext, "pcm16-worklet");
    workletNode.port.onmessage = (event: MessageEvent) => {
      const data = event.data as { pcm?: ArrayBuffer; level?: number };
      if (!data?.pcm) return;
      const level = typeof data.level === "number" ? data.level : 0;
      handlers.onLevel?.(level);
      handlers.onChunk(data.pcm, level);
    };

    // Keep the graph alive without playing mic audio through speakers.
    const mute = audioContext.createGain();
    mute.gain.value = 0;
    sourceNode.connect(workletNode);
    workletNode.connect(mute);
    mute.connect(audioContext.destination);
    active = true;
  }

  function stopTracks() {
    mediaStream?.getTracks().forEach((track) => track.stop());
    mediaStream = null;
  }

  function stop(): void {
    active = false;
    if (workletNode) {
      workletNode.port.onmessage = null;
      workletNode.disconnect();
      workletNode = null;
    }
    if (sourceNode) {
      sourceNode.disconnect();
      sourceNode = null;
    }
    stopTracks();
    if (audioContext) {
      void audioContext.close();
      audioContext = null;
    }
  }

  return {
    start,
    stop,
    get active() {
      return active;
    },
  };
}
