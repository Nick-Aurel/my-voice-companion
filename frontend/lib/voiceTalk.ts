/**
 * Natural-voice talk loop: capture → VAD → release → playback,
 * with fade-then-confirm barge-in while speaking.
 */

import { BargeInDetector } from "./audio/bargeIn";
import { createMicCapture, MIC_PERMISSION_EXPLAIN } from "./audio/capture";
import { turnNumberFromId } from "./audio/frames";
import { PlaybackQueue } from "./audio/playback";
import { EndpointVad } from "./audio/vad";
import {
  createBrowserVoice,
  detectBrowserVoiceCapabilities,
  isFirefoxBrowser,
  FIREFOX_NOTICE,
} from "./browserVoice";
import type { AnswerMode, SpeakingSpeed } from "./types";
import {
  phaseFromServerState,
  toProtocolAnswerMode,
  useVoiceUiStore,
  type VoiceBadgeMode,
} from "./voiceUi";
import {
  VoiceSocket,
  type ServerToClientMessage,
} from "./voiceSocket";

export type VoiceTalkOptions = {
  endpointSilenceMs: number;
  holdToTalk: boolean;
  answerMode?: AnswerMode;
  voiceId?: string;
  speakingSpeed?: SpeakingSpeed;
  backendUrl?: string;
  onLevel?: (level: number) => void;
  onNotice?: (message: string) => void;
  onError?: (message: string) => void;
  onListeningChange?: (listening: boolean) => void;
  onServerEvent?: (event: ServerToClientMessage) => void;
  onSentenceStarted?: (sentenceId: number) => void;
  onInterrupted?: () => void;
};

export type VoiceTalkController = {
  startTalking: () => Promise<void>;
  stopTalking: () => void;
  stopPlayback: () => void;
  setMuted: (muted: boolean) => void;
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
  let bargeCapture = createMicCapture({
    onChunk: () => {},
    onError: (message) => options.onError?.(message),
  });
  let vad: EndpointVad | null = null;
  let bargeIn: BargeInDetector | null = null;
  let activeTurnId: string | null = null;
  let voiceMode: VoiceBadgeMode = "natural";
  let sessionStarted = false;
  let modeReady: { resolve: () => void } | null = null;
  let muted = false;
  const speakingSpeed = options.speakingSpeed ?? 1;
  const browserVoice = createBrowserVoice();
  const caps = detectBrowserVoiceCapabilities();
  const socketRef: { current: VoiceSocket | null } = { current: null };

  const playback = new PlaybackQueue({
    onProgress: (event) => {
      if (event.event === "started") {
        options.onSentenceStarted?.(event.sentenceId);
      }
      if (!activeTurnId || !socketRef.current) return;
      socketRef.current.send({
        type: "playback_progress",
        turnId: activeTurnId,
        sentenceId: event.sentenceId,
        event: event.event,
      });
    },
  });

  function publishNotice(message: string) {
    useVoiceUiStore.getState().setNotice(message);
    options.onNotice?.(message);
  }

  function publishError(message: string) {
    useVoiceUiStore.getState().setNotice(message);
    useVoiceUiStore.getState().setPhase("error");
    options.onError?.(message);
  }

  function confirmInterrupt() {
    playback.stop();
    browserVoice.cancelSpeak();
    if (activeTurnId) {
      playback.cancelTurn(turnNumberFromId(activeTurnId));
      socket.send({ type: "interrupt" });
    }
    stopBargeIn();
    browserVoice.stopListening();
    options.onInterrupted?.();
  }

  const socket = new VoiceSocket({
    backendUrl: options.backendUrl,
    onEvent: (event) => {
      if (event.type === "notice" || event.type === "error") {
        publishNotice(event.message);
      }
      if (event.type === "voice_mode") {
        if (
          event.mode === "natural" ||
          event.mode === "browser" ||
          event.mode === "text"
        ) {
          voiceMode = event.mode;
          useVoiceUiStore.getState().setBadgeMode(event.mode);
        }
        publishNotice(event.reason);
        modeReady?.resolve();
        modeReady = null;
      }
      if (event.type === "audio_format") {
        playback.setSampleRate(event.sampleRate);
      }
      if (event.type === "partial_transcript") {
        useVoiceUiStore.getState().setLiveWords(event.text);
      }
      if (event.type === "final_transcript") {
        activeTurnId = event.turnId;
        playback.setActiveTurn(turnNumberFromId(event.turnId));
        useVoiceUiStore.getState().setLiveWords("");
      }
      if (event.type === "speak_text") {
        if (!muted) {
          browserVoice.speak(event.text, { rate: speakingSpeed });
        }
      }
      if (event.type === "state_change") {
        const phase = phaseFromServerState(event.state);
        if (phase) useVoiceUiStore.getState().setPhase(phase);
        if (
          voiceMode === "natural" &&
          (event.state === "speaking" || event.state === "ducked")
        ) {
          void startBargeIn();
        } else {
          stopBargeIn();
        }
      }
      options.onServerEvent?.(event);
    },
    onBinary: (data) => {
      playback.pushBinary(data);
    },
    onError: (message) => publishError(message),
  });
  socketRef.current = socket;

  function setListening(next: boolean) {
    listening = next;
    if (next) {
      useVoiceUiStore.getState().setPhase("listening");
      useVoiceUiStore.getState().setLiveWords("");
    } else if (useVoiceUiStore.getState().phase === "listening") {
      useVoiceUiStore.getState().setPhase("idle");
    }
    options.onListeningChange?.(next);
  }

  async function ensureSession(): Promise<void> {
    if (socket.getStatus() === "open" && sessionStarted) return;
    await socket.connect();
    const wait = new Promise<void>((resolve) => {
      modeReady = { resolve };
    });
    socket.startSession({
      answerMode: toProtocolAnswerMode(options.answerMode ?? "both"),
      voiceId: options.voiceId ?? "default",
      speakingSpeed,
      endpointSilenceMs: options.endpointSilenceMs,
      holdToTalk: options.holdToTalk,
      clientVoiceCapabilities: caps,
    });
    sessionStarted = true;
    await wait;
  }

  function endUtterance() {
    if (ending || !listening) return;
    ending = true;
    capture.stop();
    setListening(false);
    useVoiceUiStore.getState().setPhase("thinking");
    socket.send({ type: "release" });
    ending = false;
  }

  async function startBargeIn(): Promise<void> {
    if (bargeIn || listening) return;
    bargeIn = new BargeInDetector({
      onDuck: () => playback.duck(),
      onRestore: () => playback.restore(),
      onConfirm: () => confirmInterrupt(),
    });
    bargeIn.start();
    bargeCapture = createMicCapture({
      onChunk: (_pcm, level) => {
        options.onLevel?.(level);
        bargeIn?.pushLevel(level);
      },
      onError: (message) => publishError(message),
    });
    try {
      await bargeCapture.start();
    } catch {
      stopBargeIn();
    }
  }

  function stopBargeIn(): void {
    bargeIn?.stop();
    bargeIn = null;
    bargeCapture.stop();
  }

  async function startTalking(): Promise<void> {
    if (listening) {
      if (options.holdToTalk) return;
      stopTalking();
      return;
    }

    if (isFirefoxBrowser() && voiceMode !== "natural") {
      publishError(FIREFOX_NOTICE);
      return;
    }

    void MIC_PERMISSION_EXPLAIN;
    stopBargeIn();
    await ensureSession();

    if (voiceMode === "text") {
      publishError(FIREFOX_NOTICE);
      return;
    }

    if (voiceMode === "browser") {
      setListening(true);
      browserVoice.startListening({
        onResult: (result) => {
          useVoiceUiStore.getState().setLiveWords(result.text);
          if (!result.isFinal || !result.text) return;
          const turnId = activeTurnId ?? `t_${Date.now()}`;
          activeTurnId = turnId;
          socket.send({
            type: "client_transcript",
            turnId,
            text: result.text,
          });
          useVoiceUiStore.getState().setLiveWords("");
          useVoiceUiStore.getState().setPhase("thinking");
          setListening(false);
        },
        onError: (message) => {
          publishError(message);
          setListening(false);
        },
        onEnd: () => setListening(false),
      });
      return;
    }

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
        publishError(message);
        capture.stop();
        setListening(false);
      },
    });

    await capture.start();
    setListening(true);
  }

  function stopTalking(): void {
    if (!listening) return;
    if (voiceMode === "browser") {
      browserVoice.stopListening();
      setListening(false);
      return;
    }
    vad?.release();
    if (listening) {
      endUtterance();
    }
  }

  function stopPlayback(): void {
    confirmInterrupt();
  }

  function setMuted(next: boolean): void {
    muted = next;
    playback.setMuted(next);
    useVoiceUiStore.getState().setMuted(next);
    if (next) {
      browserVoice.cancelSpeak();
    }
  }

  function disconnect(): void {
    capture.stop();
    stopBargeIn();
    playback.stop();
    browserVoice.cancelSpeak();
    browserVoice.stopListening();
    setListening(false);
    useVoiceUiStore.getState().resetTurnUi();
    socket.disconnect();
  }

  return {
    startTalking,
    stopTalking,
    stopPlayback,
    setMuted,
    disconnect,
    get listening() {
      return listening;
    },
  };
}
