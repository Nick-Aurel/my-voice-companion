"use client";

import { useEffect, useRef, useState } from "react";
import { MIC_PERMISSION_EXPLAIN } from "@/lib/audio/capture";
import { useChatStore } from "@/lib/store";
import { createVoiceTalk } from "@/lib/voiceTalk";
import {
  applyVoiceEvent,
  markVoiceInterrupted,
  noteSentenceStarted,
  resetVoiceTurnUi,
} from "@/lib/voiceTurnUi";
import { MicIcon } from "./icons";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent focus-visible:outline-solid";

type TalkControlsProps = {
  ready: boolean;
};

/**
 * Temporary talk button + level meter for step 2.3.
 * Full voice screen arrives in 2.8.
 */
export function TalkControls({ ready }: TalkControlsProps) {
  const endpointSilenceMs = useChatStore(
    (state) => state.settings.endpointSilenceMs,
  );
  const holdToTalk = useChatStore((state) => state.settings.holdToTalk);
  const [listening, setListening] = useState(false);
  const [level, setLevel] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const talkRef = useRef<ReturnType<typeof createVoiceTalk> | null>(null);

  useEffect(() => {
    const controller = createVoiceTalk({
      endpointSilenceMs,
      holdToTalk,
      onLevel: setLevel,
      onListeningChange: (next) => {
        setListening(next);
        if (!next) setLevel(0);
      },
      onNotice: setNotice,
      onError: setNotice,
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
    };
  }, [endpointSilenceMs, holdToTalk]);

  async function start() {
    if (!ready || !talkRef.current || listening) return;
    setNotice(null);
    try {
      await talkRef.current.startTalking();
    } catch {
      // Capture already reported a one-sentence error.
    }
  }

  function stop() {
    talkRef.current?.stopTalking();
  }

  async function onClick() {
    if (holdToTalk) return;
    if (listening) stop();
    else await start();
  }

  const meterWidth = `${Math.min(100, Math.round(level * 200))}%`;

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
