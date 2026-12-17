"use client";

import { useLayoutEffect, useRef } from "react";
import type { KeyboardEvent } from "react";
import { sendDraft, stopStreaming } from "@/lib/sendTurn";
import { useChatStore } from "@/lib/store";
import { MicIcon, SendIcon, StopIcon } from "./icons";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent focus-visible:outline-solid";

const FIELD_MAX_HEIGHT = 160;

type ComposerProps = {
  ready: boolean;
};

export function Composer({ ready }: ComposerProps) {
  const draft = useChatStore((state) => state.draft);
  const openChatId = useChatStore((state) => state.openChatId);
  const isThinking = useChatStore((state) => state.isThinking);
  const setDraft = useChatStore((state) => state.setDraft);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const skipFocus = useRef(true);
  const canSend = ready && !isThinking && draft.trim().length > 0;

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.style.height = "0px";
    const full = field.scrollHeight;
    field.style.height = `${Math.min(full, FIELD_MAX_HEIGHT)}px`;
    field.style.overflowY = full > FIELD_MAX_HEIGHT ? "auto" : "hidden";
  }, [draft]);

  useLayoutEffect(() => {
    if (!ready) return;
    if (skipFocus.current) {
      skipFocus.current = false;
      return;
    }
    fieldRef.current?.focus();
  }, [ready, openChatId]);

  function send() {
    if (!canSend) return;
    void sendDraft();
    fieldRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
      return;
    }
    event.preventDefault();
    send();
  }

  return (
    <form
      aria-label="Message"
      className="shrink-0 border-t border-line bg-canvas px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <div className="mx-auto flex w-full max-w-2xl items-end gap-2">
        <span title="Voice is arriving soon" className="inline-flex cursor-not-allowed">
          <button
            type="button"
            disabled
            aria-label="Voice is arriving soon"
            className="pointer-events-none grid size-11 place-items-center rounded-lg text-muted"
          >
            <MicIcon />
          </button>
        </span>
        <label htmlFor="composer-input" className="sr-only">
          Message
        </label>
        <textarea
          id="composer-input"
          ref={fieldRef}
          rows={1}
          value={draft}
          disabled={!ready}
          placeholder="Message"
          enterKeyHint="send"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          className={`max-h-40 min-h-11 min-w-0 flex-1 resize-none rounded-2xl border border-line bg-surface px-4 py-2.5 text-base leading-relaxed text-ink outline-none placeholder:text-muted disabled:opacity-60 ${focusRing}`}
        />
        {isThinking ? (
          <button
            type="button"
            aria-label="Stop"
            onClick={() => stopStreaming()}
            className={`grid size-11 shrink-0 place-items-center rounded-full bg-accent text-accent-ink hover:opacity-90 ${focusRing}`}
          >
            <StopIcon />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send"
            className={`grid size-11 shrink-0 place-items-center rounded-full bg-accent text-accent-ink hover:opacity-90 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted disabled:opacity-100 ${focusRing}`}
          >
            <SendIcon />
          </button>
        )}
      </div>
    </form>
  );
}
