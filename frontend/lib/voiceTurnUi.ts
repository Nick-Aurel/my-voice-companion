/**
 * Applies natural-voice server events to the chat store so spoken turns
 * show up like typed ones (user transcript + streaming assistant text).
 */

import { titleFromFirstMessage } from "./sendTurn";
import { useChatStore } from "./store";
import type { ServerToClientMessage } from "./voiceSocket";

type ActiveVoiceUi = {
  chatId: string;
  turnId: string;
  assistantId: string | null;
};

let active: ActiveVoiceUi | null = null;

function ensureOpenChat(): string {
  const state = useChatStore.getState();
  let chatId = state.openChatId;
  const open =
    chatId !== null && state.chats.some((chat) => chat.id === chatId);
  if (!chatId || !open) {
    chatId = state.newChat();
  }
  return chatId;
}

/** Handle one server event for the temporary talk UI. */
export function applyVoiceEvent(event: ServerToClientMessage): void {
  if (event.type === "final_transcript") {
    const chatId = ensureOpenChat();
    const store = useChatStore.getState();
    const chat = store.chats.find((item) => item.id === chatId);
    const isFirstUser = !chat?.messages.some((message) => message.role === "user");
    store.addMessage(chatId, {
      role: "user",
      text: event.text,
      status: "sent",
    });
    if (isFirstUser) {
      const title = titleFromFirstMessage(event.text);
      if (title) store.setTitle(chatId, title);
    }
    store.setThinking(true);
    active = { chatId, turnId: event.turnId, assistantId: null };
    return;
  }

  if (!active) return;
  if (
    (event.type === "assistant_text_delta" ||
      event.type === "sentence" ||
      event.type === "metrics") &&
    "turnId" in event &&
    event.turnId !== active.turnId
  ) {
    return;
  }

  if (event.type === "assistant_text_delta") {
    const store = useChatStore.getState();
    if (!active.assistantId) {
      active.assistantId = store.addMessage(active.chatId, {
        role: "assistant",
        text: event.text,
        status: "streaming",
      });
    } else {
      store.appendToMessage(active.chatId, active.assistantId, event.text);
    }
    return;
  }

  if (event.type === "metrics") {
    const store = useChatStore.getState();
    if (active.assistantId) {
      store.setMessageStatus(active.chatId, active.assistantId, "done");
    }
    if (store.openChatId === active.chatId) {
      store.setThinking(false);
    }
    active = null;
  }
}

export function resetVoiceTurnUi(): void {
  if (active && useChatStore.getState().openChatId === active.chatId) {
    useChatStore.getState().setThinking(false);
  }
  active = null;
}
