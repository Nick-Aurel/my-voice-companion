"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { hydrateChatStore, useChatStore } from "@/lib/store";
import { Composer } from "./Composer";
import { Conversation } from "./Conversation";
import { SettingsPanel } from "./SettingsPanel";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { VoiceModeScreen } from "./VoiceModeScreen";
import { VoiceSessionProvider } from "./VoiceSession";

export function AppShell() {
  const theme = useChatStore((state) => state.settings.theme);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    let cancelled = false;
    // Saved chats load synchronously. The promise resolves on the next tick,
    // which is when the shell may safely show them.
    void hydrateChatStore().then(() => {
      if (!cancelled) setReady(true);
    });
    document.documentElement.classList.toggle(
      "dark",
      useChatStore.getState().settings.theme === "dark",
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useLayoutEffect(() => {
    if (!ready) return;
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [ready, theme]);

  useEffect(() => {
    if (!sidebarOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSidebarOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sidebarOpen]);

  const sidebarClass = sidebarOpen
    ? "fixed inset-y-0 left-0 z-40 flex h-full w-72 max-w-[85vw] shrink-0 flex-col border-r border-line bg-sidebar shadow-xl md:static md:z-auto md:max-w-none md:shadow-none"
    : "hidden h-full w-72 shrink-0 flex-col border-r border-line bg-sidebar md:flex";

  return (
    <VoiceSessionProvider ready={ready}>
      <div className="flex h-full overflow-hidden bg-canvas text-ink">
        {sidebarOpen ? (
          <button
            type="button"
            className="fixed inset-0 z-30 bg-ink/40 md:hidden"
            aria-label="Close menu"
            onClick={() => setSidebarOpen(false)}
          />
        ) : null}
        <aside id="chat-sidebar" className={sidebarClass}>
          <Sidebar ready={ready} onDismiss={() => setSidebarOpen(false)} />
        </aside>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <TopBar
            ready={ready}
            menuOpen={sidebarOpen}
            onMenu={() => setSidebarOpen((open) => !open)}
          />
          <main className="flex min-h-0 min-w-0 flex-1 flex-col">
            <Conversation ready={ready} />
            <Composer ready={ready} />
          </main>
        </div>
        <VoiceModeScreen ready={ready} />
        <SettingsPanel ready={ready} />
      </div>
    </VoiceSessionProvider>
  );
}
