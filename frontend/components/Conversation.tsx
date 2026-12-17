"use client";

import { useLayoutEffect, useRef } from "react";
import type { Message } from "@/lib/types";
import { useChatStore } from "@/lib/store";

const EMPTY_MESSAGES: Message[] = [];

const EXAMPLE_PROMPTS = [
  "Help me think through a decision I'm stuck on",
  "Ask me questions until this idea gets clearer",
  "Help me practice explaining something simply",
];

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent focus-visible:outline-solid";

type ConversationProps = {
  ready: boolean;
};

export function Conversation({ ready }: ConversationProps) {
  const messages = useChatStore((state) => {
    const open = state.chats.find((chat) => chat.id === state.openChatId);
    return open?.messages ?? EMPTY_MESSAGES;
  });
  const isThinking = useChatStore((state) => state.isThinking);
  const listRef = useRef<HTMLDivElement>(null);
  const last = messages[messages.length - 1];
  const showThinking =
    ready && isThinking && last?.status !== "streaming";

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    list.scrollTop = list.scrollHeight;
  }, [ready, messages.length, last?.text, last?.status, showThinking]);

  return (
    <div
      ref={listRef}
      className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto"
      aria-label="Conversation"
    >
      {!ready ? null : messages.length === 0 ? (
        <div className="mx-auto flex h-full w-full max-w-2xl flex-col items-center justify-center px-4 py-10 text-center">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            What are we thinking through today?
          </h2>
          <ul className="mt-6 flex w-full max-w-md flex-col gap-2">
            {EXAMPLE_PROMPTS.map((prompt) => (
              <li key={prompt}>
                <button
                  type="button"
                  onClick={() => {
                    if (!ready) return;
                    useChatStore.getState().setDraft(prompt);
                    requestAnimationFrame(() => {
                      const field = document.getElementById("composer-input");
                      if (!(field instanceof HTMLTextAreaElement)) return;
                      field.focus();
                      field.setSelectionRange(field.value.length, field.value.length);
                    });
                  }}
                  className={`w-full rounded-xl border border-line bg-surface px-4 py-3 text-left text-sm text-ink hover:border-accent ${focusRing}`}
                >
                  {prompt}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <ol className="mx-auto flex w-full min-w-0 max-w-2xl flex-col gap-4 px-4 py-6">
          {messages.map((message) => (
            <MessageBubble key={message.id} message={message} />
          ))}
          {showThinking ? (
            <li className="list-none">
              <p role="status" className="flex items-center gap-2 text-sm text-muted">
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="thinking-dot inline-block size-1.5 rounded-full bg-current" />
                  <span className="thinking-dot inline-block size-1.5 rounded-full bg-current" />
                  <span className="thinking-dot inline-block size-1.5 rounded-full bg-current" />
                </span>
                Thinking…
              </p>
            </li>
          ) : null}
        </ol>
      )}
    </div>
  );
}

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === "user";
  return (
    <li className={`flex min-w-0 list-none ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] min-w-0 overflow-x-auto rounded-2xl px-4 py-3 ${
          isUser
            ? "rounded-br-md bg-accent text-accent-ink"
            : "rounded-bl-md border border-line bg-surface text-ink"
        }`}
      >
        <span className="sr-only">{isUser ? "You" : "Companion"}</span>
        <p className="whitespace-pre-wrap break-normal text-left text-[15px] leading-relaxed">
          {message.status === "interrupted" && message.heardText
            ? message.heardText
            : message.text}
        </p>
        {message.status === "stopped" ? (
          <p className={`mt-1 text-xs ${isUser ? "text-accent-ink/80" : "text-muted"}`}>
            Stopped
          </p>
        ) : null}
        {message.status === "interrupted" ? (
          <p className={`mt-1 text-xs ${isUser ? "text-accent-ink/80" : "text-muted"}`}>
            Interrupted
          </p>
        ) : null}
      </div>
    </li>
  );
}
