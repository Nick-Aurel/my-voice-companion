"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useChatStore } from "@/lib/store";
import { createVoiceTalk, type VoiceTalkController } from "@/lib/voiceTalk";
import {
  applyVoiceEvent,
  markVoiceInterrupted,
  noteSentenceStarted,
  resetVoiceTurnUi,
} from "@/lib/voiceTurnUi";
import { useVoiceUiStore } from "@/lib/voiceUi";

type VoiceSessionValue = {
  listening: boolean;
  level: number;
  start: () => Promise<void>;
  stop: () => void;
  stopPlayback: () => void;
  setMuted: (muted: boolean) => void;
};

const VoiceSessionContext = createContext<VoiceSessionValue | null>(null);

type VoiceSessionProviderProps = {
  ready: boolean;
  children: ReactNode;
};

/**
 * One shared talk controller for the composer mic and the voice mode screen.
 */
export function VoiceSessionProvider({
  ready,
  children,
}: VoiceSessionProviderProps) {
  const endpointSilenceMs = useChatStore(
    (state) => state.settings.endpointSilenceMs,
  );
  const holdToTalk = useChatStore((state) => state.settings.holdToTalk);
  const answerMode = useChatStore((state) => state.settings.answerMode);
  const voiceId = useChatStore((state) => state.settings.voiceId);
  const speakingSpeed = useChatStore((state) => state.settings.speakingSpeed);

  const [listening, setListening] = useState(false);
  const [level, setLevel] = useState(0);
  const talkRef = useRef<VoiceTalkController | null>(null);

  useEffect(() => {
    const controller = createVoiceTalk({
      endpointSilenceMs,
      holdToTalk,
      answerMode,
      voiceId,
      speakingSpeed,
      onLevel: setLevel,
      onListeningChange: (next) => {
        setListening(next);
        if (!next) setLevel(0);
      },
      onServerEvent: applyVoiceEvent,
      onSentenceStarted: noteSentenceStarted,
      onInterrupted: () => {
        markVoiceInterrupted();
      },
    });
    talkRef.current = controller;
    return () => {
      controller.disconnect();
      talkRef.current = null;
      resetVoiceTurnUi();
      useVoiceUiStore.getState().resetTurnUi();
    };
  }, [endpointSilenceMs, holdToTalk, answerMode, voiceId, speakingSpeed]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Dev/test seam for Playwright voice-screen text states (not shipped UX).
    if (process.env.NODE_ENV === "production") return;
    const hooks = {
      setPhase: useVoiceUiStore.getState().setPhase,
      setBadgeMode: useVoiceUiStore.getState().setBadgeMode,
      setLiveWords: useVoiceUiStore.getState().setLiveWords,
      setNotice: useVoiceUiStore.getState().setNotice,
      openVoiceScreen: () => useVoiceUiStore.getState().setVoiceScreenOpen(true),
    };
    (
      window as Window & { __mvcVoiceUi?: typeof hooks }
    ).__mvcVoiceUi = hooks;
    return () => {
      delete (window as Window & { __mvcVoiceUi?: typeof hooks }).__mvcVoiceUi;
    };
  }, []);

  const value = useMemo<VoiceSessionValue>(
    () => ({
      listening,
      level,
      start: async () => {
        if (!ready || !talkRef.current || listening) return;
        useVoiceUiStore.getState().setNotice(null);
        try {
          await talkRef.current.startTalking();
        } catch {
          // Capture already reported a one-sentence error.
        }
      },
      stop: () => {
        talkRef.current?.stopTalking();
      },
      stopPlayback: () => {
        talkRef.current?.stopPlayback();
      },
      setMuted: (muted) => {
        talkRef.current?.setMuted(muted);
      },
    }),
    [ready, listening, level],
  );

  return (
    <VoiceSessionContext.Provider value={value}>
      {children}
    </VoiceSessionContext.Provider>
  );
}

export function useVoiceSession(): VoiceSessionValue {
  const value = useContext(VoiceSessionContext);
  if (!value) {
    throw new Error("useVoiceSession must be used inside VoiceSessionProvider");
  }
  return value;
}
