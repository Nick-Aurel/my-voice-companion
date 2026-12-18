import { create } from "zustand";
import { persist, type PersistStorage, type StorageValue } from "zustand/middleware";
import type {
  AnswerMode,
  Chat,
  EndpointSilenceMs,
  Message,
  MessageStatus,
  Settings,
  SpeakingSpeed,
  Theme,
} from "./types";

export const CHAT_STORAGE_KEY = "mvc-v1";

export const STORAGE_NOTICE =
  "Saved chats couldn't be read, so this is a fresh start.";

export const DEFAULT_SETTINGS: Settings = {
  theme: "light",
  endpointSilenceMs: 800,
  holdToTalk: false,
  answerMode: "both",
  voiceId: "default",
  speakingSpeed: 1,
};

export const VOICE_OPTIONS = [
  { id: "default", label: "Default" },
  { id: "hannah", label: "Hannah" },
] as const;

export const SPEAKING_SPEED_OPTIONS: readonly {
  value: SpeakingSpeed;
  label: string;
}[] = [
  { value: 0.75, label: "Slow" },
  { value: 1, label: "Normal" },
  { value: 1.25, label: "Fast" },
];

export const PAUSE_LENGTH_OPTIONS: readonly {
  value: EndpointSilenceMs;
  label: string;
}[] = [
  { value: 500, label: "Short" },
  { value: 800, label: "Normal" },
  { value: 1200, label: "Long" },
];

export const ANSWER_MODE_OPTIONS: readonly {
  value: AnswerMode;
  label: string;
}[] = [
  { value: "both", label: "Voice and text" },
  { value: "voice", label: "Voice only" },
  { value: "text", label: "Text only" },
];

const ENDPOINT_OPTIONS: readonly EndpointSilenceMs[] = [500, 800, 1200];
const ANSWER_MODES: readonly AnswerMode[] = ["voice", "text", "both"];
const SPEAKING_SPEEDS: readonly SpeakingSpeed[] = [0.75, 1, 1.25];
const VOICE_IDS = new Set<string>(VOICE_OPTIONS.map((option) => option.id));

export type NewMessage = {
  role: Message["role"];
  text: string;
  status: MessageStatus;
  heardText?: string;
};

type PersistedChatState = {
  chats: Chat[];
  openChatId: string | null;
  settings: Settings;
};

export type ChatState = PersistedChatState & {
  draft: string;
  isThinking: boolean;
  /** Set when saved data could not be parsed. Null when storage is fine. */
  storageNotice: string | null;
  newChat: () => string;
  selectChat: (chatId: string) => void;
  deleteChat: (chatId: string) => void;
  setDraft: (draft: string) => void;
  setThinking: (isThinking: boolean) => void;
  /** Returns the new message id, or null if that chat does not exist. */
  addMessage: (chatId: string, message: NewMessage) => string | null;
  appendToMessage: (chatId: string, messageId: string, chunk: string) => void;
  setMessageStatus: (
    chatId: string,
    messageId: string,
    status: MessageStatus,
    extras?: { heardText?: string },
  ) => void;
  setTitle: (chatId: string, title: string) => void;
  setTheme: (theme: Theme) => void;
  setEndpointSilenceMs: (ms: EndpointSilenceMs) => void;
  setHoldToTalk: (holdToTalk: boolean) => void;
  setAnswerMode: (answerMode: AnswerMode) => void;
  setVoiceId: (voiceId: string) => void;
  setSpeakingSpeed: (speakingSpeed: SpeakingSpeed) => void;
};

const MESSAGE_STATUSES: readonly MessageStatus[] = [
  "sent",
  "streaming",
  "done",
  "stopped",
  "interrupted",
];

function emptyPersisted(): PersistedChatState {
  return {
    chats: [],
    openChatId: null,
    settings: { ...DEFAULT_SETTINGS },
  };
}

function readSettings(value: unknown): Settings | null {
  if (!isRecord(value)) return null;
  if (value.theme !== "light" && value.theme !== "dark") return null;

  let endpointSilenceMs: EndpointSilenceMs = DEFAULT_SETTINGS.endpointSilenceMs;
  if (
    typeof value.endpointSilenceMs === "number" &&
    ENDPOINT_OPTIONS.includes(value.endpointSilenceMs as EndpointSilenceMs)
  ) {
    endpointSilenceMs = value.endpointSilenceMs as EndpointSilenceMs;
  }

  let answerMode: AnswerMode = DEFAULT_SETTINGS.answerMode;
  if (
    typeof value.answerMode === "string" &&
    ANSWER_MODES.includes(value.answerMode as AnswerMode)
  ) {
    answerMode = value.answerMode as AnswerMode;
  }

  let voiceId = DEFAULT_SETTINGS.voiceId;
  if (typeof value.voiceId === "string" && VOICE_IDS.has(value.voiceId)) {
    voiceId = value.voiceId;
  }

  let speakingSpeed: SpeakingSpeed = DEFAULT_SETTINGS.speakingSpeed;
  if (
    typeof value.speakingSpeed === "number" &&
    SPEAKING_SPEEDS.includes(value.speakingSpeed as SpeakingSpeed)
  ) {
    speakingSpeed = value.speakingSpeed as SpeakingSpeed;
  }

  return {
    theme: value.theme,
    endpointSilenceMs,
    holdToTalk: value.holdToTalk === true,
    answerMode,
    voiceId,
    speakingSpeed,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readMessage(value: unknown): Message | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || value.id.length === 0) return null;
  if (value.role !== "user" && value.role !== "assistant") return null;
  if (typeof value.text !== "string") return null;
  if (typeof value.createdAt !== "number" || !Number.isFinite(value.createdAt)) {
    return null;
  }
  if (
    typeof value.status !== "string" ||
    !MESSAGE_STATUSES.includes(value.status as MessageStatus)
  ) {
    return null;
  }
  if (value.heardText !== undefined && typeof value.heardText !== "string") {
    return null;
  }

  const message: Message = {
    id: value.id,
    role: value.role,
    text: value.text,
    createdAt: value.createdAt,
    status: value.status as MessageStatus,
  };
  if (typeof value.heardText === "string") {
    message.heardText = value.heardText;
  }
  return message;
}

function readChat(value: unknown): Chat | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || value.id.length === 0) return null;
  if (typeof value.title !== "string") return null;
  if (typeof value.createdAt !== "number" || !Number.isFinite(value.createdAt)) {
    return null;
  }
  if (typeof value.updatedAt !== "number" || !Number.isFinite(value.updatedAt)) {
    return null;
  }
  if (!Array.isArray(value.messages)) return null;

  const messages: Message[] = [];
  for (const item of value.messages) {
    const message = readMessage(item);
    if (!message) return null;
    messages.push(message);
  }

  return {
    id: value.id,
    title: value.title,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    messages,
  };
}

function readPersisted(value: unknown): PersistedChatState | null {
  if (!isRecord(value)) return null;
  if (!Array.isArray(value.chats)) return null;

  const chats: Chat[] = [];
  for (const item of value.chats) {
    const chat = readChat(item);
    if (!chat) return null;
    chats.push(chat);
  }

  if (value.openChatId !== null && typeof value.openChatId !== "string") {
    return null;
  }
  const settings = readSettings(value.settings);
  if (!settings) return null;

  let openChatId = value.openChatId;
  if (
    openChatId !== null &&
    !chats.some((chat) => chat.id === openChatId)
  ) {
    openChatId = null;
  }

  return {
    chats,
    openChatId,
    settings,
  };
}

/** Set by storage.getItem when the saved blob cannot be parsed. Read once by merge. */
let pendingNotice: string | null = null;

/**
 * Set when merge turns a saved "streaming" message into "stopped".
 * Rehydrate does not write storage, so hydrateChatStore saves once afterward.
 */
let streamsNeedSaving = false;

function readLocalStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function writeEmpty(storage: Storage, name: string) {
  const value: StorageValue<PersistedChatState> = {
    state: emptyPersisted(),
    version: 0,
  };
  try {
    storage.setItem(name, JSON.stringify(value));
  } catch {
    // The in-memory store still resets. A full or blocked disk can wait.
  }
}

const storage: PersistStorage<PersistedChatState> = {
  getItem: (name) => {
    pendingNotice = null;
    const localStorage = readLocalStorage();
    if (!localStorage) return null;

    let raw: string | null;
    try {
      raw = localStorage.getItem(name);
    } catch {
      pendingNotice = STORAGE_NOTICE;
      return { state: emptyPersisted(), version: 0 };
    }
    if (raw === null) return null;

    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed)) {
        pendingNotice = STORAGE_NOTICE;
        writeEmpty(localStorage, name);
        return { state: emptyPersisted(), version: 0 };
      }
      const state = readPersisted(parsed.state);
      if (!state) {
        pendingNotice = STORAGE_NOTICE;
        writeEmpty(localStorage, name);
        return { state: emptyPersisted(), version: 0 };
      }
      return { state, version: 0 };
    } catch {
      pendingNotice = STORAGE_NOTICE;
      writeEmpty(localStorage, name);
      return { state: emptyPersisted(), version: 0 };
    }
  },
  setItem: (name, value) => {
    const localStorage = readLocalStorage();
    if (!localStorage) return;
    try {
      localStorage.setItem(name, JSON.stringify(value));
    } catch {
      // Keep the in-memory session if the browser refuses the write.
    }
  },
  removeItem: (name) => {
    const localStorage = readLocalStorage();
    if (!localStorage) return;
    try {
      localStorage.removeItem(name);
    } catch {
      // Nothing else to clear.
    }
  },
};

function createMessage(input: NewMessage): Message {
  const message: Message = {
    id: crypto.randomUUID(),
    role: input.role,
    text: input.text,
    createdAt: Date.now(),
    status: input.status,
  };
  if (input.heardText !== undefined) {
    message.heardText = input.heardText;
  }
  return message;
}

/** A reply still marked streaming was cut off when the page closed. */
function settleStreamingMessages(chats: Chat[]): Chat[] {
  let changed = false;
  const next = chats.map((chat) => {
    if (!chat.messages.some((message) => message.status === "streaming")) {
      return chat;
    }
    changed = true;
    return {
      ...chat,
      messages: chat.messages.map((message) =>
        message.status === "streaming"
          ? { ...message, status: "stopped" as const }
          : message,
      ),
    };
  });
  if (changed) streamsNeedSaving = true;
  return changed ? next : chats;
}

function withUpdatedChat(
  chats: Chat[],
  chatId: string,
  update: (chat: Chat) => Chat,
): Chat[] | null {
  let found = false;
  const next = chats.map((chat) => {
    if (chat.id !== chatId) return chat;
    found = true;
    return update(chat);
  });
  return found ? next : null;
}

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      chats: [],
      openChatId: null,
      draft: "",
      isThinking: false,
      settings: { ...DEFAULT_SETTINGS },
      storageNotice: null,

      newChat: () => {
        const now = Date.now();
        const chat: Chat = {
          id: crypto.randomUUID(),
          title: "New chat",
          createdAt: now,
          updatedAt: now,
          messages: [],
        };
        set((state) => ({
          chats: [chat, ...state.chats],
          openChatId: chat.id,
          draft: "",
          isThinking: false,
        }));
        return chat.id;
      },

      selectChat: (chatId) => {
        set((state) => {
          if (state.openChatId === chatId) return state;
          if (!state.chats.some((chat) => chat.id === chatId)) return state;
          return { openChatId: chatId, draft: "", isThinking: false };
        });
      },

      deleteChat: (chatId) => {
        set((state) => {
          if (!state.chats.some((chat) => chat.id === chatId)) return state;
          const chats = state.chats.filter((chat) => chat.id !== chatId);
          const deletedOpen = state.openChatId === chatId;
          return {
            chats,
            openChatId: deletedOpen ? (chats[0]?.id ?? null) : state.openChatId,
            draft: deletedOpen ? "" : state.draft,
            isThinking: deletedOpen ? false : state.isThinking,
          };
        });
      },

      setDraft: (draft) => {
        set({ draft });
      },

      setThinking: (isThinking) => {
        set({ isThinking });
      },

      addMessage: (chatId, input) => {
        if (!get().chats.some((chat) => chat.id === chatId)) return null;
        const message = createMessage(input);
        set((state) => {
          const chats = withUpdatedChat(state.chats, chatId, (chat) => ({
            ...chat,
            updatedAt: message.createdAt,
            messages: [...chat.messages, message],
          }));
          return chats ? { chats } : state;
        });
        return message.id;
      },

      appendToMessage: (chatId, messageId, chunk) => {
        const current = get().chats.find((chat) => chat.id === chatId);
        if (!current?.messages.some((message) => message.id === messageId)) {
          return;
        }
        const updatedAt = Date.now();
        set((state) => ({
          chats: state.chats.map((chat) =>
            chat.id === chatId
              ? {
                  ...chat,
                  updatedAt,
                  messages: chat.messages.map((message) =>
                    message.id === messageId
                      ? { ...message, text: message.text + chunk }
                      : message,
                  ),
                }
              : chat,
          ),
        }));
      },

      setMessageStatus: (chatId, messageId, status, extras) => {
        const current = get().chats.find((chat) => chat.id === chatId);
        if (!current?.messages.some((message) => message.id === messageId)) {
          return;
        }
        const updatedAt = Date.now();
        set((state) => ({
          chats: state.chats.map((chat) =>
            chat.id === chatId
              ? {
                  ...chat,
                  updatedAt,
                  messages: chat.messages.map((message) =>
                    message.id === messageId
                      ? {
                          ...message,
                          status,
                          ...(extras?.heardText !== undefined
                            ? { heardText: extras.heardText }
                            : {}),
                        }
                      : message,
                  ),
                }
              : chat,
          ),
        }));
      },

      setTitle: (chatId, title) => {
        const updatedAt = Date.now();
        set((state) => {
          const chats = withUpdatedChat(state.chats, chatId, (chat) => ({
            ...chat,
            title,
            updatedAt,
          }));
          return chats ? { chats } : state;
        });
      },

      setTheme: (theme) => {
        set((state) => ({ settings: { ...state.settings, theme } }));
      },

      setEndpointSilenceMs: (endpointSilenceMs) => {
        set((state) => ({ settings: { ...state.settings, endpointSilenceMs } }));
      },

      setHoldToTalk: (holdToTalk) => {
        set((state) => ({ settings: { ...state.settings, holdToTalk } }));
      },

      setAnswerMode: (answerMode) => {
        set((state) => ({ settings: { ...state.settings, answerMode } }));
      },

      setVoiceId: (voiceId) => {
        if (!VOICE_IDS.has(voiceId)) return;
        set((state) => ({ settings: { ...state.settings, voiceId } }));
      },

      setSpeakingSpeed: (speakingSpeed) => {
        set((state) => ({ settings: { ...state.settings, speakingSpeed } }));
      },
    }),
    {
      name: CHAT_STORAGE_KEY,
      // Wait for hydrateChatStore(). Reading localStorage during create()
      // would make the first client render differ from the server HTML.
      skipHydration: true,
      storage,
      partialize: (state) => ({
        chats: state.chats,
        openChatId: state.openChatId,
        settings: state.settings,
      }),
      merge: (persistedState, currentState) => {
        const notice = pendingNotice;
        pendingNotice = null;
        const persisted = readPersisted(persistedState);
        if (!persisted) {
          if (persistedState == null) {
            return notice
              ? { ...currentState, storageNotice: notice }
              : currentState;
          }
          return {
            ...currentState,
            ...emptyPersisted(),
            storageNotice: notice ?? STORAGE_NOTICE,
          };
        }
        return {
          ...currentState,
          ...persisted,
          chats: settleStreamingMessages(persisted.chats),
          storageNotice: notice,
        };
      },
    },
  ),
);

/**
 * Load saved chats after the first paint.
 * Call this once from a client effect. The server render and the first
 * client render both use the empty default, so hydration matches.
 * Any saved message still marked "streaming" becomes "stopped".
 */
export function hydrateChatStore(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  streamsNeedSaving = false;
  return useChatStore.persist.rehydrate().then(() => {
    if (!streamsNeedSaving) return;
    streamsNeedSaving = false;
    useChatStore.setState((state) => ({ chats: state.chats }));
  });
}
