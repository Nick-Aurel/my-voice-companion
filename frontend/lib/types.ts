/**
 * Data shapes from docs/design.md section 4.3.
 * Later-stage fields are defined now so saved chats do not need a migration.
 */

export type MessageStatus =
  | "sent"
  | "streaming"
  | "done"
  | "stopped"
  | "interrupted";

export type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** Unix time in milliseconds. */
  createdAt: number;
  status: MessageStatus;
  /** Stage 2: what was actually played aloud. */
  heardText?: string;
};

export type Chat = {
  id: string;
  title: string;
  /** Unix time in milliseconds. */
  createdAt: number;
  /** Unix time in milliseconds. */
  updatedAt: number;
  messages: Message[];
};

export type Theme = "light" | "dark";

/** Pause length before end-of-turn: Short 500 / Normal 800 / Long 1200. */
export type EndpointSilenceMs = 500 | 800 | 1200;

/** How answers are delivered. UI "both" maps to protocol "voice+text". */
export type AnswerMode = "voice" | "text" | "both";

/** Speaking rate sent to the server and used by browser speechSynthesis. */
export type SpeakingSpeed = 0.75 | 1 | 1.25;

export type Settings = {
  theme: Theme;
  /** Silence before the turn ends (ms). Default 800. */
  endpointSilenceMs: EndpointSilenceMs;
  /** When true, the turn ends on button release instead of silence. */
  holdToTalk: boolean;
  answerMode: AnswerMode;
  /** Mouth voice id (e.g. default / hannah). */
  voiceId: string;
  speakingSpeed: SpeakingSpeed;
};
