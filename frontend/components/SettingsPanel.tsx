"use client";

import { useEffect, useId, useRef } from "react";
import {
  ANSWER_MODE_OPTIONS,
  PAUSE_LENGTH_OPTIONS,
  SPEAKING_SPEED_OPTIONS,
  useChatStore,
  VOICE_OPTIONS,
} from "@/lib/store";
import type {
  AnswerMode,
  EndpointSilenceMs,
  SpeakingSpeed,
} from "@/lib/types";
import { useVoiceUiStore } from "@/lib/voiceUi";
import { CloseIcon } from "./icons";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent focus-visible:outline-solid";

const PRIVACY_NOTE =
  "No recordings are stored here — only the words you keep in chats. Browser speech recognition may send audio to the browser vendor. Free-tier providers may use prompts to improve their models; skip anything sensitive.";

type SettingsPanelProps = {
  ready: boolean;
};

export function SettingsPanel({ ready }: SettingsPanelProps) {
  const open = useVoiceUiStore((state) => state.settingsOpen);
  const setSettingsOpen = useVoiceUiStore((state) => state.setSettingsOpen);
  const settings = useChatStore((state) => state.settings);
  const setAnswerMode = useChatStore((state) => state.setAnswerMode);
  const setVoiceId = useChatStore((state) => state.setVoiceId);
  const setSpeakingSpeed = useChatStore((state) => state.setSpeakingSpeed);
  const setEndpointSilenceMs = useChatStore(
    (state) => state.setEndpointSilenceMs,
  );
  const setHoldToTalk = useChatStore((state) => state.setHoldToTalk);
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement;
    panelRef.current?.querySelector<HTMLElement>("button, select")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSettingsOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [open, setSettingsOpen]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close settings"
        onClick={() => setSettingsOpen(false)}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[90dvh] w-full max-w-md flex-col overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 shadow-xl sm:rounded-2xl"
      >
        <div className="mb-4 flex items-center gap-2">
          <h2 id={titleId} className="min-w-0 flex-1 text-lg font-semibold">
            Settings
          </h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={() => setSettingsOpen(false)}
            className={`grid size-10 place-items-center rounded-lg text-ink hover:bg-canvas ${focusRing}`}
          >
            <CloseIcon />
          </button>
        </div>

        <fieldset disabled={!ready} className="flex flex-col gap-5">
          <SettingSelect
            id="setting-answer-mode"
            label="Answer mode"
            value={settings.answerMode}
            onChange={(value) => setAnswerMode(value as AnswerMode)}
            options={ANSWER_MODE_OPTIONS.map((option) => ({
              value: option.value,
              label: option.label,
            }))}
          />

          <SettingSelect
            id="setting-voice"
            label="Voice"
            value={settings.voiceId}
            onChange={(value) => setVoiceId(value)}
            options={VOICE_OPTIONS.map((option) => ({
              value: option.id,
              label: option.label,
            }))}
          />

          <SettingSelect
            id="setting-speaking-speed"
            label="Speaking speed"
            value={String(settings.speakingSpeed)}
            onChange={(value) =>
              setSpeakingSpeed(Number(value) as SpeakingSpeed)
            }
            options={SPEAKING_SPEED_OPTIONS.map((option) => ({
              value: String(option.value),
              label: option.label,
            }))}
          />

          <SettingSelect
            id="setting-pause-length"
            label="Pause length"
            value={String(settings.endpointSilenceMs)}
            onChange={(value) =>
              setEndpointSilenceMs(Number(value) as EndpointSilenceMs)
            }
            options={PAUSE_LENGTH_OPTIONS.map((option) => ({
              value: String(option.value),
              label: option.label,
            }))}
          />

          <label className="flex items-center justify-between gap-3 text-sm">
            <span className="font-medium text-ink">Hold to talk</span>
            <input
              type="checkbox"
              checked={settings.holdToTalk}
              onChange={(event) => setHoldToTalk(event.target.checked)}
              className={`size-5 accent-accent ${focusRing}`}
            />
          </label>
        </fieldset>

        <p className="mt-6 text-sm leading-relaxed text-muted">{PRIVACY_NOTE}</p>
      </div>
    </div>
  );
}

function SettingSelect({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium text-ink">{label}</span>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`h-11 rounded-xl border border-line bg-canvas px-3 text-ink ${focusRing}`}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
