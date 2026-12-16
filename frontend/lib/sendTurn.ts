import { fakeBrain } from "./fakeBrain";
import { useChatStore } from "./store";

const TITLE_WORD_LIMIT = 6;

type ActiveTurn = {
  chatId: string;
  controller: AbortController;
};

let activeTurn: ActiveTurn | null = null;

/** First user message becomes the chat title: the first six words. */
export function titleFromFirstMessage(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, TITLE_WORD_LIMIT)
    .join(" ");
}

/**
 * Send the current draft into the open chat.
 * A second call while a reply is in progress does nothing.
 * Typing can still change the draft; this only reads it at the start.
 */
export async function sendDraft(): Promise<void> {
  const start = useChatStore.getState();
  if (start.isThinking) return;

  const text = start.draft.trim();
  if (!text) return;

  let chatId = start.openChatId;
  const chatIsOpen =
    chatId !== null && start.chats.some((chat) => chat.id === chatId);
  if (!chatId || !chatIsOpen) {
    chatId = start.newChat();
  }

  const chat = useChatStore.getState().chats.find((item) => item.id === chatId);
  const isFirstUserMessage = !chat?.messages.some(
    (message) => message.role === "user",
  );

  activeTurn?.controller.abort();
  const controller = new AbortController();
  activeTurn = { chatId, controller };

  const store = useChatStore.getState();
  store.addMessage(chatId, { role: "user", text, status: "sent" });
  if (isFirstUserMessage) {
    const title = titleFromFirstMessage(text);
    if (title) store.setTitle(chatId, title);
  }
  store.setDraft("");
  store.setThinking(true);

  let assistantId: string | null = null;
  try {
    for await (const chunk of fakeBrain(controller.signal)) {
      if (!assistantId) {
        assistantId = useChatStore.getState().addMessage(chatId, {
          role: "assistant",
          text: chunk,
          status: "streaming",
        });
        if (!assistantId) break;
      } else {
        useChatStore.getState().appendToMessage(chatId, assistantId, chunk);
      }
    }
    if (assistantId) {
      useChatStore.getState().setMessageStatus(
        chatId,
        assistantId,
        controller.signal.aborted ? "stopped" : "done",
      );
    }
  } catch {
    // An aborted or failed stream keeps the words already shown.
    if (assistantId) {
      useChatStore.getState().setMessageStatus(chatId, assistantId, "stopped");
    }
  } finally {
    const stillThisTurn = activeTurn?.controller === controller;
    if (stillThisTurn) activeTurn = null;
    if (stillThisTurn && useChatStore.getState().openChatId === chatId) {
      useChatStore.getState().setThinking(false);
    }
  }
}

/** Stop the reply that is streaming now, if there is one. */
export function stopStreaming() {
  activeTurn?.controller.abort();
}
