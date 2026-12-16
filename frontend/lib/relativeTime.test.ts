import { describe, expect, it } from "vitest";
import { formatRelativeTime } from "./relativeTime";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

describe("formatRelativeTime", () => {
  const now = Date.UTC(2026, 5, 15, 12, 0, 0);

  it("uses a compact form through the last few weeks", () => {
    expect(formatRelativeTime(now, now)).toBe("just now");
    expect(formatRelativeTime(now - 59_000, now)).toBe("just now");
    expect(formatRelativeTime(now - 5 * MINUTE, now)).toBe("5m ago");
    expect(formatRelativeTime(now - 3 * HOUR, now)).toBe("3h ago");
    expect(formatRelativeTime(now - 2 * DAY, now)).toBe("2d ago");
    expect(formatRelativeTime(now - 3 * WEEK, now)).toBe("3w ago");
  });

  it("uses a short date once the chat is older than a month", () => {
    const then = new Date(2026, 0, 15, 12).getTime();
    const later = new Date(2026, 5, 1, 12).getTime();
    expect(formatRelativeTime(then, later)).toBe(
      new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
      }).format(then),
    );

    const previousYear = new Date(2024, 0, 15, 12).getTime();
    expect(formatRelativeTime(previousYear, later)).toBe(
      new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(previousYear),
    );
  });
});
