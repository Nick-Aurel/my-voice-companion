import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHAT_STORAGE_KEY,
  DEFAULT_SETTINGS,
  STORAGE_NOTICE,
  hydrateChatStore,
  useChatStore,
} from "./store";

function resetStore() {
  useChatStore.setState({
    chats: [],
    openChatId: null,
    draft: "",
    isThinking: false,
    settings: { ...DEFAULT_SETTINGS },
    storageNotice: null,
  });
}

function installLocalStorage(entries?: Record<string, string>) {
  const memory = new Map<string, string>(Object.entries(entries ?? {}));
  const localStorage: Storage = {
    get length() {
      return memory.size;
    },
    clear() {
      memory.clear();
    },
    getItem(key) {
      return memory.has(key) ? (memory.get(key) ?? null) : null;
    },
    key(index) {
      return [...memory.keys()][index] ?? null;
    },
    removeItem(key) {
      memory.delete(key);
    },
    setItem(key, value) {
      memory.set(key, value);
    },
  };
  vi.stubGlobal("window", { localStorage });
  return memory;
}

beforeEach(() => {
  resetStore();
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetStore();
});

describe("newChat", () => {
  it("opens a new empty chat at the top and clears the draft", () => {
    useChatStore.getState().setDraft("halfway through a thought");
    const firstId = useChatStore.getState().newChat();
    const secondId = useChatStore.getState().newChat();
    const { chats, openChatId, draft, isThinking } = useChatStore.getState();

    expect(chats.map((chat) => chat.id)).toEqual([secondId, firstId]);
    expect(openChatId).toBe(secondId);
    expect(draft).toBe("");
    expect(isThinking).toBe(false);
    expect(chats[0]).toMatchObject({
      id: secondId,
      title: "New chat",
      messages: [],
    });
    expect(chats[0]?.createdAt).toEqual(chats[0]?.updatedAt);
  });
});

describe("deleteChat", () => {
  it("removes the open chat and opens the next one", () => {
    const firstId = useChatStore.getState().newChat();
    const secondId = useChatStore.getState().newChat();
    useChatStore.getState().setDraft("keep me only if this chat stays");

    useChatStore.getState().deleteChat(secondId);
    let state = useChatStore.getState();
    expect(state.chats.map((chat) => chat.id)).toEqual([firstId]);
    expect(state.openChatId).toBe(firstId);
    expect(state.draft).toBe("");

    useChatStore.getState().setDraft("still writing");
    useChatStore.getState().deleteChat("missing");
    state = useChatStore.getState();
    expect(state.chats).toHaveLength(1);
    expect(state.draft).toBe("still writing");

    useChatStore.getState().deleteChat(firstId);
    state = useChatStore.getState();
    expect(state.chats).toEqual([]);
    expect(state.openChatId).toBeNull();
    expect(state.draft).toBe("");
  });

  it("leaves the open chat alone when a different chat is deleted", () => {
    const firstId = useChatStore.getState().newChat();
    const secondId = useChatStore.getState().newChat();
    useChatStore.getState().setDraft("open draft");

    useChatStore.getState().deleteChat(firstId);
    const state = useChatStore.getState();
    expect(state.chats.map((chat) => chat.id)).toEqual([secondId]);
    expect(state.openChatId).toBe(secondId);
    expect(state.draft).toBe("open draft");
  });
});

describe("settings", () => {
  it("updates answer mode, voice, speed, pause, and hold-to-talk", () => {
    const store = useChatStore.getState();
    store.setAnswerMode("voice");
    store.setVoiceId("hannah");
    store.setSpeakingSpeed(1.25);
    store.setEndpointSilenceMs(1200);
    store.setHoldToTalk(true);

    expect(useChatStore.getState().settings).toMatchObject({
      answerMode: "voice",
      voiceId: "hannah",
      speakingSpeed: 1.25,
      endpointSilenceMs: 1200,
      holdToTalk: true,
    });

    store.setVoiceId("not-a-voice");
    expect(useChatStore.getState().settings.voiceId).toBe("hannah");
  });
});

describe("addMessage", () => {
  it("appends a message to the given chat, including an interrupted heard reply", () => {
    const openId = useChatStore.getState().newChat();
    const otherId = useChatStore.getState().newChat();

    const userMessageId = useChatStore.getState().addMessage(openId, {
      role: "user",
      text: "Explain the pause",
      status: "sent",
    });
    const heardId = useChatStore.getState().addMessage(openId, {
      role: "assistant",
      text: "A pause can still be the same thought. The rest was not played.",
      status: "interrupted",
      heardText: "A pause can still be the same thought.",
    });

    expect(useChatStore.getState().addMessage("missing", {
      role: "user",
      text: "nowhere",
      status: "sent",
    })).toBeNull();

    const open = useChatStore.getState().chats.find((chat) => chat.id === openId);
    const other = useChatStore.getState().chats.find((chat) => chat.id === otherId);
    expect(userMessageId).toEqual(expect.any(String));
    expect(open?.messages).toHaveLength(2);
    expect(open?.messages[0]).toMatchObject({
      id: userMessageId,
      role: "user",
      text: "Explain the pause",
      status: "sent",
    });
    expect(open?.messages[1]).toMatchObject({
      id: heardId,
      role: "assistant",
      text: "A pause can still be the same thought. The rest was not played.",
      status: "interrupted",
      heardText: "A pause can still be the same thought.",
    });
    expect(open?.updatedAt).toBe(open?.messages[1]?.createdAt);
    expect(other?.messages).toEqual([]);
    expect(useChatStore.getState().chats.map((chat) => chat.id)).toEqual([
      otherId,
      openId,
    ]);
  });
});

describe("saved chats", () => {
  it("keeps the default state until hydrateChatStore runs", async () => {
    installLocalStorage({
      [CHAT_STORAGE_KEY]: JSON.stringify({
        state: {
          chats: [
            {
              id: "saved-chat",
              title: "Saved",
              createdAt: 1,
              updatedAt: 2,
              messages: [
                {
                  id: "saved-message",
                  role: "assistant",
                  text: "Heard and unheard.",
                  createdAt: 2,
                  status: "interrupted",
                  heardText: "Heard",
                },
              ],
            },
          ],
          openChatId: "saved-chat",
          settings: { theme: "dark" },
        },
        version: 0,
      }),
    });

    expect(useChatStore.getState().chats).toEqual([]);
    expect(useChatStore.getState().settings.theme).toBe("light");

    await hydrateChatStore();

    const state = useChatStore.getState();
    expect(state.openChatId).toBe("saved-chat");
    expect(state.settings.theme).toBe("dark");
    expect(state.chats[0]?.messages[0]).toMatchObject({
      status: "interrupted",
      heardText: "Heard",
    });
    expect(state.storageNotice).toBeNull();
    expect(state.draft).toBe("");
  });

  it("starts fresh and sets storageNotice when saved data cannot be parsed", async () => {
    const memory = installLocalStorage({
      [CHAT_STORAGE_KEY]: "{not json",
    });

    await hydrateChatStore();

    const state = useChatStore.getState();
    expect(state.chats).toEqual([]);
    expect(state.openChatId).toBeNull();
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
    expect(state.storageNotice).toBe(STORAGE_NOTICE);

    const saved = JSON.parse(memory.get(CHAT_STORAGE_KEY) ?? "");
    expect(saved.state.chats).toEqual([]);
    expect(saved.state.storageNotice).toBeUndefined();
  });

  it("starts fresh when the saved shape is not a chat list", async () => {
    installLocalStorage({
      [CHAT_STORAGE_KEY]: JSON.stringify({
        state: { chats: "nope", openChatId: null, settings: { theme: "dark" } },
        version: 0,
      }),
    });

    await hydrateChatStore();

    const state = useChatStore.getState();
    expect(state.chats).toEqual([]);
    expect(state.settings.theme).toBe("light");
    expect(state.storageNotice).toBe(STORAGE_NOTICE);
  });

  it("marks a saved streaming message stopped and writes that back", async () => {
    const memory = installLocalStorage({
      [CHAT_STORAGE_KEY]: JSON.stringify({
        state: {
          chats: [
            {
              id: "half",
              title: "Half written",
              createdAt: 10,
              updatedAt: 20,
              messages: [
                {
                  id: "user-message",
                  role: "user",
                  text: "Keep going",
                  createdAt: 11,
                  status: "sent",
                },
                {
                  id: "live-message",
                  role: "assistant",
                  text: "Partial",
                  createdAt: 20,
                  status: "streaming",
                },
              ],
            },
            {
              id: "finished",
              title: "Finished",
              createdAt: 1,
              updatedAt: 4,
              messages: [
                {
                  id: "done-message",
                  role: "assistant",
                  text: "All done",
                  createdAt: 4,
                  status: "done",
                },
              ],
            },
          ],
          openChatId: "half",
          settings: { theme: "dark" },
        },
        version: 0,
      }),
    });

    await hydrateChatStore();

    const state = useChatStore.getState();
    expect(state.chats[0]?.updatedAt).toBe(20);
    expect(state.chats[0]?.messages[0]?.status).toBe("sent");
    expect(state.chats[0]?.messages[1]).toMatchObject({
      id: "live-message",
      text: "Partial",
      status: "stopped",
    });
    expect(state.chats[1]?.messages[0]?.status).toBe("done");
    expect(state.settings.theme).toBe("dark");

    const saved = JSON.parse(memory.get(CHAT_STORAGE_KEY) ?? "");
    expect(saved.state.chats[0].messages[1].status).toBe("stopped");
    expect(saved.state.chats[0].updatedAt).toBe(20);
    expect(saved.state.chats[1].messages[0].status).toBe("done");
  });
});
