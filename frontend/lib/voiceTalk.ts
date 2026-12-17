/**
 * Temporary natural-voice talk loop for step 2.3:
 * connect → capture PCM → VAD endpoint → release → mock ears on the server.
 */

import { createMicCapture, MIC_PERMISSION_EXPLAIN } from "./audio/capture";
import { turnNumberFromId } from "./audio/frames";
import { PlaybackQueue } from "./audio/playback";
import { EndpointVad } from "./audio/vad";
import {
  VoiceSocket,
  type ServerToClientMessage,
} from "./voiceSocket";

export type VoiceTalkOptions = {
  endpointSilenceMs: number;
  holdToTalk: boolean;
  backendUrl?: string;
  onLevel?: (level: number) => void;
  onNotice?: (message: string) => void;
  onError?: (message: string) => void;
  onListeningChange?: (listening: boolean) => void;
  onServerEvent?: (event: ServerToClientMessage) => void;
};

export type VoiceTalkController = {
  /** Start (or continue) a listen turn. */
  startTalking: () => Promise<void>;
  /** End the turn early (also used for hold-to-talk release). */
  stopTalking: () => void;
  /** Silence playback immediately (Stop / interrupt). */
  stopPlayback: () => void;
  disconnect: () => void;
  readonly listening: boolean;
};

export function createVoiceTalk(options: VoiceTalkOptions): VoiceTalkController {
  let listening = false;
  let ending = false;
  let capture = createMicCapture({
    onChunk: () => {},
    onError: (message) => options.onError?.(message),
  });
  let vad: EndpointVad | null = null;
  let activeTurnId: string | null = null;
  const socketRef: { current: VoiceSocket | null } = { current: null };

  const playback = new PlaybackQueue({
    onProgress: (event) => {
      if (!activeTurnId || !socketRef.current) return;
      socketRef.current.send({
        type: "playback_progress",
        turnId: activeTurnId,
        sentenceId: event.sentenceId,
        event: event.event,
      });
    },
  });

  const socket = new VoiceSocket({
    backendUrl: options.backendUrl,
    onEvent: (event) => {
      if (event.type === "notice" || event.type === "error") {
        options.onNotice?.(event.message);
      }
      if (event.type === "audio_format") {
        playback.setSampleRate(event.sampleRate);
      }
      if (event.type === "final_transcript") {
        activeTurnId = event.turnId;
        playback.setActiveTurn(turnNumberFromId(event.turnId));
      }
      options.onServerEvent?.(event);
    },
    onBinary: (data) => {
      playback.pushBinary(data);
    },
    onError: (message) => options.onError?.(message),
  });
  socketRef.current = socket;

  function setListening(next: boolean) {
    listening = next;
    options.onListeningChange?.(next);
  }

  async function ensureSession(): Promise<void> {
    if (socket.getStatus() !== "open") {
      await socket.connect();
      socket.startSession({
        answerMode: "voice+text",
        voiceId: "default",
        speakingSpeed: 1.0,
        endpointSilenceMs: options.endpointSilenceMs,
        holdToTalk: options.holdToTalk,
        clientVoiceCapabilities: { recognition: false, synthesis: false },
      });
    }
  }

  function endUtterance() {
    if (ending || !listening) return;
    ending = true;
    capture.stop();
    setListening(false);
    socket.send({ type: "release" });
    ending = false;
  }

  async function startTalking(): Promise<void> {
    if (listening) {
      if (options.holdToTalk) return;
      stopTalking();
      return;
    }

    // One-sentence mic explanation before the browser prompt.
    void MIC_PERMISSION_EXPLAIN;

    await ensureSession();

    vad = new EndpointVad({
      endpointSilenceMs: options.endpointSilenceMs,
      holdToTalk: options.holdToTalk,
      onEndpoint: () => endUtterance(),
    });
    vad.start();

    capture = createMicCapture({
      onChunk: (pcm, level) => {
        options.onLevel?.(level);
        vad?.pushLevel(level);
        socket.sendBinary(pcm);
      },
      onLevel: (level) => options.onLevel?.(level),
      onError: (message) => {
        options.onError?.(message);
        capture.stop();
        setListening(false);
      },
    });

    await capture.start();
    setListening(true);
  }

  function stopTalking(): void {
    if (!listening) return;
    vad?.release();
    if (listening) {
      // release() should have called onEndpoint; belt-and-suspenders:
      endUtterance();
    }
  }

  function stopPlayback(): void {
    playback.stop();
    if (activeTurnId) {
      playback.cancelTurn(turnNumberFromId(activeTurnId));
      socket.send({ type: "interrupt" });
    }
  }

  function disconnect(): void {
    capture.stop();
    playback.stop();
    setListening(false);
    socket.disconnect();
  }

  return {
    startTalking,
    stopTalking,
    stopPlayback,
    disconnect,
    get listening() {
      return listening;
    },
  };
}
