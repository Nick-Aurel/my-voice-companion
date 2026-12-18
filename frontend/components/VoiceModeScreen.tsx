"use client";

import { useEffect } from "react";
import { MIC_PERMISSION_EXPLAIN } from "@/lib/audio/capture";
import { useChatStore } from "@/lib/store";
import {
  badgeLabelForMode,
  statusLineForPhase,
  useVoiceUiStore,
} from "@/lib/voiceUi";
import { CloseIcon, MicIcon, MuteIcon, StopIcon, UnmuteIcon } from "./icons";
import { useVoiceSession } from "./VoiceSession";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent focus-visible:outline-solid";

type VoiceModeScreenProps = {
  ready: boolean;
};

export function VoiceModeScreen({ ready }: VoiceModeScreenProps) {
  const open = useVoiceUiStore((state) => state.voiceScreenOpen);
  const setVoiceScreenOpen = useVoiceUiStore((state) => state.setVoiceScreenOpen);
  const phase = useVoiceUiStore((state) => state.phase);
  const badgeMode = useVoiceUiStore((state) => state.badgeMode);
  const liveWords = useVoiceUiStore((state) => state.liveWords);
  const notice = useVoiceUiStore((state) => state.notice);
  const muted = useVoiceUiStore((state) => state.muted);
  const holdToTalk = useChatStore((state) => state.settings.holdToTalk);
  const { listening, level, start, stop, stopPlayback, setMuted } =
    useVoiceSession();

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setVoiceScreenOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setVoiceScreenOpen]);

  if (!open) return null;

  const status = statusLineForPhase(phase);
  const badge = badgeLabelForMode(badgeMode);
  const meterWidth = `${Math.min(100, Math.round(level * 200))}%`;
  const speaking =
    phase === "speaking" || phase === "ducked" || phase === "thinking";

  async function onTalkClick() {
    if (!ready || holdToTalk) return;
    if (listening) stop();
    else await start();
  }

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-canvas text-ink"
      role="dialog"
      aria-modal="true"
      aria-label="Voice mode"
    >
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3">
        <button
          type="button"
          aria-label="Close voice mode"
          onClick={() => setVoiceScreenOpen(false)}
          className={`grid size-11 place-items-center rounded-lg hover:bg-surface ${focusRing}`}
        >
          <CloseIcon />
        </button>
        <h2 className="min-w-0 flex-1 truncate text-base font-semibold">
          Voice mode
        </h2>
        {badge ? (
          <span
            data-testid="voice-badge"
            className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted"
          >
            {badge}
          </span>
        ) : null}
      </header>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-6 pb-10">
        <p
          role="status"
          data-testid="voice-status"
          className="text-center text-lg font-medium tracking-tight"
        >
          {status}
        </p>

        {liveWords ? (
          <p
            data-testid="voice-live-words"
            className="max-w-md text-center text-base text-muted"
          >
            {liveWords}
          </p>
        ) : (
          <p className="max-w-md text-center text-sm text-muted">
            {MIC_PERMISSION_EXPLAIN}
          </p>
        )}

        <span title={MIC_PERMISSION_EXPLAIN} className="inline-flex">
          <button
            type="button"
            disabled={!ready}
            aria-label={listening ? "Stop talking" : "Talk"}
            aria-pressed={listening}
            onClick={() => {
              void onTalkClick();
            }}
            onPointerDown={() => {
              if (holdToTalk) void start();
            }}
            onPointerUp={() => {
              if (holdToTalk) stop();
            }}
            onPointerCancel={() => {
              if (holdToTalk) stop();
            }}
            className={`grid size-28 place-items-center rounded-full shadow-sm transition-colors ${focusRing} ${
              listening
                ? "bg-accent text-accent-ink"
                : "border border-line bg-surface text-ink hover:border-accent disabled:opacity-50"
            }`}
          >
            <MicIcon className="size-10" />
          </button>
        </span>

        <div
          className="h-1.5 w-40 overflow-hidden rounded-full bg-line"
          aria-hidden="true"
        >
          <div
            className="h-full bg-accent transition-[width] duration-75"
            style={{ width: listening ? meterWidth : "0%" }}
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Stop"
            disabled={!ready || (!speaking && !listening)}
            onClick={() => {
              if (listening) stop();
              stopPlayback();
            }}
            className={`inline-flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium hover:bg-sidebar disabled:opacity-40 ${focusRing}`}
          >
            <StopIcon />
            Stop
          </button>
          <button
            type="button"
            aria-label={muted ? "Unmute" : "Mute"}
            aria-pressed={muted}
            disabled={!ready}
            onClick={() => setMuted(!muted)}
            className={`inline-flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium hover:bg-sidebar disabled:opacity-40 ${focusRing}`}
          >
            {muted ? <UnmuteIcon /> : <MuteIcon />}
            {muted ? "Unmute" : "Mute"}
          </button>
        </div>

        {notice ? (
          <p
            role="status"
            data-testid="voice-notice"
            className="max-w-md text-center text-sm text-muted"
          >
            {notice}
          </p>
        ) : null}
      </div>
    </div>
  );
}
