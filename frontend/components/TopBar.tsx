"use client";

import { useChatStore } from "@/lib/store";
import { useVoiceUiStore } from "@/lib/voiceUi";
import {
  MenuIcon,
  MoonIcon,
  SettingsIcon,
  SunIcon,
  VoiceMark,
} from "./icons";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent focus-visible:outline-solid";

type TopBarProps = {
  ready: boolean;
  menuOpen: boolean;
  onMenu: () => void;
};

export function TopBar({ ready, menuOpen, onMenu }: TopBarProps) {
  const title = useChatStore((state) => {
    const open = state.chats.find((chat) => chat.id === state.openChatId);
    return open?.title ?? "My Voice Companion";
  });
  const theme = useChatStore((state) => state.settings.theme);
  const setTheme = useChatStore((state) => state.setTheme);
  const setVoiceScreenOpen = useVoiceUiStore((state) => state.setVoiceScreenOpen);
  const setSettingsOpen = useVoiceUiStore((state) => state.setSettingsOpen);
  const dark = theme === "dark";

  function toggleTheme() {
    if (!ready) return;
    setTheme(dark ? "light" : "dark");
  }

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-2 md:px-4">
      <button
        type="button"
        className={`grid size-11 place-items-center rounded-lg text-ink hover:bg-canvas md:hidden ${focusRing}`}
        aria-label={menuOpen ? "Close menu" : "Open menu"}
        aria-expanded={menuOpen}
        aria-controls="chat-sidebar"
        onClick={onMenu}
      >
        <MenuIcon />
      </button>
      <h1 className="min-w-0 flex-1 truncate text-base font-semibold tracking-tight">
        {ready ? title : "My Voice Companion"}
      </h1>
      <button
        type="button"
        disabled={!ready}
        aria-label="Open voice mode"
        onClick={() => {
          if (!ready) return;
          setVoiceScreenOpen(true);
        }}
        className={`grid size-9 place-items-center rounded-full border border-line bg-canvas text-ink hover:bg-sidebar disabled:opacity-50 ${focusRing}`}
      >
        <VoiceMark className="size-4" />
      </button>
      <button
        type="button"
        disabled={!ready}
        aria-label="Open settings"
        onClick={() => {
          if (!ready) return;
          setSettingsOpen(true);
        }}
        className={`grid size-9 place-items-center rounded-full border border-line bg-canvas text-ink hover:bg-sidebar disabled:opacity-50 ${focusRing}`}
      >
        <SettingsIcon className="size-4" />
      </button>
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={ready ? (dark ? "Use light theme" : "Use dark theme") : "Theme"}
        className={`inline-flex h-9 items-center gap-2 rounded-full border border-line bg-canvas px-3 text-sm font-medium text-ink hover:bg-sidebar ${focusRing}`}
      >
        {ready ? (
          dark ? (
            <MoonIcon />
          ) : (
            <SunIcon />
          )
        ) : (
          <span className="inline-block size-4" aria-hidden="true" />
        )}
        <span>{ready ? (dark ? "Dark" : "Light") : "Theme"}</span>
      </button>
    </header>
  );
}
