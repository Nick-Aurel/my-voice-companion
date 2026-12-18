import { describe, expect, it } from "vitest";
import {
  badgeLabelForMode,
  phaseFromServerState,
  statusLineForPhase,
  toProtocolAnswerMode,
} from "./voiceUi";

describe("statusLineForPhase", () => {
  it("uses the design 6.2 labels", () => {
    expect(statusLineForPhase("listening")).toBe("Listening");
    expect(statusLineForPhase("thinking")).toBe("Thinking");
    expect(statusLineForPhase("speaking")).toBe("Speaking: talk to interrupt");
    expect(statusLineForPhase("ducked")).toBe("Speaking: talk to interrupt");
    expect(statusLineForPhase("idle")).toBe("Tap to talk");
  });
});

describe("badgeLabelForMode", () => {
  it("labels natural and browser modes", () => {
    expect(badgeLabelForMode("natural")).toBe("Natural voice");
    expect(badgeLabelForMode("browser")).toBe("Browser voice");
    expect(badgeLabelForMode(null)).toBeNull();
  });
});

describe("phaseFromServerState", () => {
  it("accepts known machine states and ignores unknowns", () => {
    expect(phaseFromServerState("listening")).toBe("listening");
    expect(phaseFromServerState("speaking")).toBe("speaking");
    expect(phaseFromServerState("mystery")).toBeNull();
  });
});

describe("toProtocolAnswerMode", () => {
  it("maps both to voice+text", () => {
    expect(toProtocolAnswerMode("both")).toBe("voice+text");
    expect(toProtocolAnswerMode("voice")).toBe("voice");
    expect(toProtocolAnswerMode("text")).toBe("text");
  });
});
