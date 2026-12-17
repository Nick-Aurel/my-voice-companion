/**
 * Voice WebSocket client: mints a session ticket, connects to /voice,
 * reconnects with exponential backoff, and exposes typed server events.
 */

export type ClientVoiceCapabilities = {
  recognition: boolean;
  synthesis: boolean;
};

export type StartSessionMessage = {
  type: "start_session";
  protocolVersion: 1;
  ticket: string;
  answerMode: "voice+text" | "voice" | "text";
  voiceId: string;
  speakingSpeed: number;
  endpointSilenceMs: number;
  holdToTalk: boolean;
  clientVoiceCapabilities: ClientVoiceCapabilities;
};

export type ClientToServerMessage =
  | StartSessionMessage
  | { type: "release" }
  | { type: "interrupt" }
  | { type: "client_transcript"; turnId: string; text: string }
  | {
      type: "playback_progress";
      turnId: string;
      sentenceId: number;
      event: "started" | "ended";
    }
  | { type: "end_session" };

export type ServerToClientMessage =
  | { type: "audio_format"; sampleRate: number; encoding: string }
  | { type: "voice_mode"; mode: string; reason: string }
  | { type: "state_change"; state: string }
  | { type: "partial_transcript"; turnId: string; text: string }
  | { type: "final_transcript"; turnId: string; text: string }
  | { type: "assistant_text_delta"; turnId: string; text: string }
  | { type: "sentence"; turnId: string; sentenceId: number; text: string }
  | { type: "speak_text"; turnId: string; sentenceId: number; text: string }
  | {
      type: "metrics";
      turnId: string;
      endpointMs: number;
      sttMs: number;
      firstTokenMs: number;
      firstAudioMs: number;
      responseMs: number;
      interSentenceGapMs: number;
    }
  | { type: "notice"; message: string }
  | { type: "error"; message: string };

export type VoiceSocketStatus =
  | "idle"
  | "connecting"
  | "open"
  | "reconnecting"
  | "closed";

type VoiceSocketOptions = {
  /** Override backend HTTP base (defaults to NEXT_PUBLIC_BACKEND_URL). */
  backendUrl?: string;
  /** Max reconnect attempts before giving up (default 8). */
  maxRetries?: number;
  /** Called whenever connection status changes. */
  onStatus?: (status: VoiceSocketStatus) => void;
  /** Called for each JSON server event. */
  onEvent?: (event: ServerToClientMessage) => void;
  /** Called for binary downlink frames (PCM). */
  onBinary?: (data: ArrayBuffer) => void;
  /** Called with a one-sentence error when connect/reconnect fails. */
  onError?: (message: string) => void;
  /** Injected fetch/WebSocket for tests. */
  fetchImpl?: typeof fetch;
  WebSocketImpl?: typeof WebSocket;
  /** Delay schedule hook for tests (receives ms, returns a Promise). */
  sleep?: (ms: number) => Promise<void>;
};

const DEFAULT_MAX_RETRIES = 8;
const BACKOFF_MS = [500, 1000, 2000, 4000, 8000, 10_000] as const;

export function getBackendHttpUrl(override?: string): string {
  const raw =
    override?.trim() ||
    (typeof process !== "undefined"
      ? process.env.NEXT_PUBLIC_BACKEND_URL?.trim()
      : undefined) ||
    "http://localhost:8000";
  return raw.replace(/\/$/, "");
}

export function httpToWsBase(httpUrl: string): string {
  const url = new URL(httpUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString().replace(/\/$/, "");
}

function backoffDelay(attempt: number): number {
  return BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)] ?? 10_000;
}

export class VoiceSocket {
  private readonly backendUrl: string;
  private readonly maxRetries: number;
  private readonly fetchImpl: typeof fetch;
  private readonly WebSocketImpl: typeof WebSocket;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly onStatus?: (status: VoiceSocketStatus) => void;
  private readonly onEvent?: (event: ServerToClientMessage) => void;
  private readonly onBinary?: (data: ArrayBuffer) => void;
  private readonly onError?: (message: string) => void;

  private socket: WebSocket | null = null;
  private ticket: string | null = null;
  private sessionId: string | null = null;
  private status: VoiceSocketStatus = "idle";
  private shouldRun = false;
  private reconnectAttempt = 0;
  private connectGeneration = 0;

  constructor(options: VoiceSocketOptions = {}) {
    this.backendUrl = getBackendHttpUrl(options.backendUrl);
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.fetchImpl = options.fetchImpl ?? fetch.bind(globalThis);
    this.WebSocketImpl = options.WebSocketImpl ?? WebSocket;
    this.sleep =
      options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.onStatus = options.onStatus;
    this.onEvent = options.onEvent;
    this.onBinary = options.onBinary;
    this.onError = options.onError;
  }

  getStatus(): VoiceSocketStatus {
    return this.status;
  }

  getSessionId(): string | null {
    return this.sessionId;
  }

  getTicket(): string | null {
    return this.ticket;
  }

  /** Send protocol start_session once the socket is open. */
  startSession(
    options: Omit<StartSessionMessage, "type" | "protocolVersion" | "ticket">,
  ): void {
    if (!this.ticket) {
      this.onError?.("Voice is not connected. Tap to try again.");
      return;
    }
    this.send({
      type: "start_session",
      protocolVersion: 1,
      ticket: this.ticket,
      ...options,
    });
  }

  async connect(): Promise<void> {
    this.shouldRun = true;
    this.reconnectAttempt = 0;
    await this.openWithRetry();
  }

  disconnect(): void {
    this.shouldRun = false;
    this.connectGeneration += 1;
    if (this.socket) {
      this.socket.close(1000, "client disconnect");
      this.socket = null;
    }
    this.setStatus("closed");
  }

  send(message: ClientToServerMessage): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.onError?.("Voice is not connected. Tap to try again.");
      return;
    }
    this.socket.send(JSON.stringify(message));
  }

  sendBinary(data: ArrayBuffer | ArrayBufferView): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.onError?.("Voice is not connected. Tap to try again.");
      return;
    }
    this.socket.send(data);
  }

  private setStatus(status: VoiceSocketStatus): void {
    this.status = status;
    this.onStatus?.(status);
  }

  private async mintTicket(): Promise<{ ticket: string; sessionId: string }> {
    const response = await this.fetchImpl(`${this.backendUrl}/api/session`, {
      method: "POST",
    });
    if (response.status === 429) {
      throw new Error("Too many sessions from this network. Try again in a minute.");
    }
    if (!response.ok) {
      throw new Error("Could not start a voice session. Tap to try again.");
    }
    const body = (await response.json()) as {
      ticket?: string;
      sessionId?: string;
    };
    if (!body.ticket || !body.sessionId) {
      throw new Error("Could not start a voice session. Tap to try again.");
    }
    return { ticket: body.ticket, sessionId: body.sessionId };
  }

  private async openWithRetry(): Promise<void> {
    const generation = ++this.connectGeneration;
    while (this.shouldRun && generation === this.connectGeneration) {
      try {
        this.setStatus(this.reconnectAttempt === 0 ? "connecting" : "reconnecting");
        await this.openOnce();
        this.reconnectAttempt = 0;
        return;
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Could not connect to voice. Tap to try again.";
        this.onError?.(message);
        if (!this.shouldRun || generation !== this.connectGeneration) {
          return;
        }
        if (this.reconnectAttempt >= this.maxRetries) {
          this.setStatus("closed");
          return;
        }
        const delay = backoffDelay(this.reconnectAttempt);
        this.reconnectAttempt += 1;
        await this.sleep(delay);
      }
    }
  }

  private async openOnce(): Promise<void> {
    const { ticket, sessionId } = await this.mintTicket();
    this.ticket = ticket;
    this.sessionId = sessionId;

    const wsUrl = `${httpToWsBase(this.backendUrl)}/voice?ticket=${encodeURIComponent(ticket)}`;

    await new Promise<void>((resolve, reject) => {
      const socket = new this.WebSocketImpl(wsUrl);
      socket.binaryType = "arraybuffer";

      const fail = (message: string) => {
        socket.onopen = null;
        socket.onerror = null;
        socket.onclose = null;
        socket.onmessage = null;
        reject(new Error(message));
      };

      socket.onopen = () => {
        this.socket = socket;
        this.setStatus("open");
        socket.onmessage = (event) => this.handleMessage(event);
        socket.onclose = () => {
          this.socket = null;
          if (this.shouldRun) {
            void this.openWithRetry();
          } else {
            this.setStatus("closed");
          }
        };
        socket.onerror = () => {
          // onclose follows; reconnect path handles it.
        };
        resolve();
      };

      socket.onerror = () => {
        fail("Could not connect to voice. Tap to try again.");
      };

      socket.onclose = () => {
        fail("Could not connect to voice. Tap to try again.");
      };
    });
  }

  private handleMessage(event: MessageEvent): void {
    if (typeof event.data !== "string") {
      if (event.data instanceof ArrayBuffer) {
        this.onBinary?.(event.data);
      }
      return;
    }
    try {
      const parsed = JSON.parse(event.data) as ServerToClientMessage;
      this.onEvent?.(parsed);
    } catch {
      this.onError?.("Got a bad message from the server. Tap to try again.");
    }
  }
}
