/**
 * Ephemeral voice-mode UI state (not persisted).
 * Updated from server events and talk controls; shown on the voice screen.
 */

import { create } from "zustand";

/** Turn-machine labels the status line shows (design 6.2 / 6.4). */
export type VoiceUiPhase =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "ducked"
  | "error";

export type VoiceBadgeMode = "natural" | "browser" | "text" | null;

export type VoiceUiState = {
  phase: VoiceUiPhase;
  badgeMode: VoiceBadgeMode;
  /** Live partial words while listening (browser recognition / partial_transcript). */
  liveWords: string;
  notice: string | null;
  muted: boolean;
  /** Full-screen voice mode open. */
  voiceScreenOpen: boolean;
  settingsOpen: boolean;
  setPhase: (phase: VoiceUiPhase) => void;
  setBadgeMode: (mode: VoiceBadgeMode) => void;
  setLiveWords: (text: string) => void;
  setNotice: (message: string | null) => void;
  setMuted: (muted: boolean) => void;
  setVoiceScreenOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  resetTurnUi: () => void;
};

export function statusLineForPhase(phase: VoiceUiPhase): string {
  switch (phase) {
    case "listening":
      return "Listening";
    case "thinking":
      return "Thinking";
    case "speaking":
    case "ducked":
      return "Speaking: talk to interrupt";
    case "error":
      return "Something went wrong";
    default:
      return "Tap to talk";
  }
}

export function badgeLabelForMode(mode: VoiceBadgeMode): string | null {
  if (mode === "natural") return "Natural voice";
  if (mode === "browser") return "Browser voice";
  if (mode === "text") return "Typing only";
  return null;
}

/** Map a server state_change value onto the status line phase. */
export function phaseFromServerState(state: string): VoiceUiPhase | null {
  switch (state) {
    case "idle":
      return "idle";
    case "listening":
      return "listening";
    case "thinking":
      return "thinking";
    case "speaking":
      return "speaking";
    case "ducked":
      return "ducked";
    case "error":
      return "error";
    default:
      return null;
  }
}

export const useVoiceUiStore = create<VoiceUiState>((set) => ({
  phase: "idle",
  badgeMode: null,
  liveWords: "",
  notice: null,
  muted: false,
  voiceScreenOpen: false,
  settingsOpen: false,

  setPhase: (phase) => set({ phase }),
  setBadgeMode: (badgeMode) => set({ badgeMode }),
  setLiveWords: (liveWords) => set({ liveWords }),
  setNotice: (notice) => set({ notice }),
  setMuted: (muted) => set({ muted }),
  setVoiceScreenOpen: (voiceScreenOpen) => set({ voiceScreenOpen }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  resetTurnUi: () =>
    set({
      phase: "idle",
      liveWords: "",
    }),
}));

/** Protocol answerMode for start_session. */
export function toProtocolAnswerMode(
  mode: "voice" | "text" | "both",
): "voice" | "text" | "voice+text" {
  if (mode === "both") return "voice+text";
  return mode;
}
