import { describe, expect, it, vi } from "vitest";
import {
  VoiceSocket,
  getBackendHttpUrl,
  httpToWsBase,
} from "./voiceSocket";

describe("voiceSocket helpers", () => {
  it("strips trailing slash from backend URL", () => {
    expect(getBackendHttpUrl("http://localhost:8000/")).toBe(
      "http://localhost:8000",
    );
  });

  it("maps http to ws", () => {
    expect(httpToWsBase("http://localhost:8000")).toBe("ws://localhost:8000");
    expect(httpToWsBase("https://api.example.com")).toBe(
      "wss://api.example.com",
    );
  });
});

describe("VoiceSocket", () => {
  it("mints a ticket then opens a websocket", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ticket: "tik", sessionId: "sid" }),
    });

    class FakeWebSocket {
      static OPEN = 1;
      readyState = 0;
      binaryType = "arraybuffer";
      url: string;
      onopen: ((ev?: unknown) => void) | null = null;
      onerror: ((ev?: unknown) => void) | null = null;
      onclose: ((ev?: unknown) => void) | null = null;
      onmessage: ((ev?: unknown) => void) | null = null;

      constructor(url: string) {
        this.url = url;
        queueMicrotask(() => {
          this.readyState = FakeWebSocket.OPEN;
          this.onopen?.({});
        });
      }

      send = vi.fn();
      close = vi.fn();
    }

    const statuses: string[] = [];
    const socket = new VoiceSocket({
      backendUrl: "http://localhost:8000",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
      onStatus: (status) => statuses.push(status),
      sleep: async () => undefined,
    });

    await socket.connect();

    expect(fetchImpl).toHaveBeenCalledWith(
      "http://localhost:8000/api/session",
      expect.objectContaining({ method: "POST" }),
    );
    expect(socket.getTicket()).toBe("tik");
    expect(socket.getSessionId()).toBe("sid");
    expect(statuses).toContain("connecting");
    expect(statuses).toContain("open");
  });
});
