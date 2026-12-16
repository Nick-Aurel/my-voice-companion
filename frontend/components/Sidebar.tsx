"use client";

import { useLayoutEffect, useState } from "react";
import { formatRelativeTime } from "@/lib/relativeTime";
import { useChatStore } from "@/lib/store";
import { CloseIcon, PlusIcon, TrashIcon, VoiceMark } from "./icons";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent focus-visible:outline-solid";

type SidebarProps = {
  /** False until saved chats have loaded. Clicks are ignored so they are not wiped. */
  ready: boolean;
  /** Close the phone drawer. On a wide screen the sidebar stays put. */
  onDismiss: () => void;
};

export function Sidebar({ ready, onDismiss }: SidebarProps) {
  const chats = useChatStore((state) => state.chats);
  const openChatId = useChatStore((state) => state.openChatId);
  const newChat = useChatStore((state) => state.newChat);
  const selectChat = useChatStore((state) => state.selectChat);
  const deleteChat = useChatStore((state) => state.deleteChat);
  const [now, setNow] = useState<number | null>(null);

  useLayoutEffect(() => {
    const tick = () => setNow(Date.now());
    queueMicrotask(tick);
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  function handleNewChat() {
    if (!ready) return;
    newChat();
    onDismiss();
  }

  return (
    <nav aria-label="Chats" className="flex h-full min-h-0 w-full flex-col">
      <div className="flex items-center gap-2 px-4 pt-4">
        <VoiceMark className="size-5 shrink-0 text-accent" />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight">
          My Voice Companion
        </p>
        <button
          type="button"
          className={`grid size-11 place-items-center rounded-lg text-ink hover:bg-surface md:hidden ${focusRing}`}
          aria-label="Close menu"
          onClick={onDismiss}
        >
          <CloseIcon />
        </button>
      </div>

      <div className="px-3 pt-4">
        <button
          type="button"
          onClick={handleNewChat}
          className={`flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2.5 text-sm font-medium text-accent-ink hover:opacity-90 ${focusRing}`}
        >
          <PlusIcon />
          New chat
        </button>
      </div>

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {!ready ? null : chats.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted">No chats yet</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {chats.map((chat) => {
              const active = chat.id === openChatId;
              const label = chat.title.trim() || "chat";
              const relative =
                now === null ? null : formatRelativeTime(chat.updatedAt, now);
              return (
                <li key={chat.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-current={active ? "true" : undefined}
                    aria-label={relative ? `${label}, ${relative}` : label}
                    onClick={() => {
                      if (!ready) return;
                      selectChat(chat.id);
                      onDismiss();
                    }}
                    className={`flex min-w-0 flex-1 items-baseline gap-3 rounded-lg border-l-2 px-2 py-2 text-left ${focusRing} ${
                      active
                        ? "border-accent bg-surface"
                        : "border-transparent hover:bg-surface/80"
                    }`}
                  >
                    <span
                      className={`min-w-0 flex-1 truncate text-sm ${
                        active ? "font-semibold" : "font-medium"
                      }`}
                    >
                      {chat.title}
                    </span>
                    <time
                      dateTime={new Date(chat.updatedAt).toISOString()}
                      className="shrink-0 text-xs text-muted"
                    >
                      {relative ?? "\u00a0"}
                    </time>
                  </button>
                  <button
                    type="button"
                    title="Delete"
                    aria-label={`Delete ${label}`}
                    onClick={() => {
                      if (!ready) return;
                      deleteChat(chat.id);
                    }}
                    className={`grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger ${focusRing}`}
                  >
                    <TrashIcon />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </nav>
  );
}
