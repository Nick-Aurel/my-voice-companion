"use client";

import { MIC_PERMISSION_EXPLAIN } from "@/lib/audio/capture";
import { useChatStore } from "@/lib/store";
import { useVoiceUiStore } from "@/lib/voiceUi";
import { MicIcon } from "./icons";
import { useVoiceSession } from "./VoiceSession";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent focus-visible:outline-solid";

type TalkControlsProps = {
  ready: boolean;
};

/** Composer mic: same session as the full voice mode screen. */
export function TalkControls({ ready }: TalkControlsProps) {
  const holdToTalk = useChatStore((state) => state.settings.holdToTalk);
  const notice = useVoiceUiStore((state) => state.notice);
  const { listening, level, start, stop } = useVoiceSession();
  const meterWidth = `${Math.min(100, Math.round(level * 200))}%`;

  async function onClick() {
    if (holdToTalk) return;
    if (listening) stop();
    else await start();
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <span title={MIC_PERMISSION_EXPLAIN} className="inline-flex">
        <button
          type="button"
          disabled={!ready}
          aria-label={listening ? "Stop talking" : "Talk"}
          aria-pressed={listening}
          onClick={() => {
            void onClick();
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
          className={`grid size-11 place-items-center rounded-lg ${focusRing} ${
            listening
              ? "bg-accent text-accent-ink"
              : "text-ink hover:bg-surface disabled:text-muted"
          }`}
        >
          <MicIcon />
        </button>
      </span>
      <div
        className="h-1 w-11 overflow-hidden rounded-full bg-line"
        aria-hidden="true"
        title="Mic level"
      >
        <div
          className="h-full bg-accent transition-[width] duration-75"
          style={{ width: listening ? meterWidth : "0%" }}
        />
      </div>
      {notice ? (
        <p role="status" className="max-w-[12rem] text-center text-xs text-muted">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
