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

export type Settings = {
  theme: Theme;
  // Stage 2 adds answerMode, voiceId, speakingSpeed, endpointSilenceMs, holdToTalk.
};
