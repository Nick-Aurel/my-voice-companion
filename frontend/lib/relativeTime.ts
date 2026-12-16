const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

/** Compact relative time: "just now", "5m ago", "3h ago", "2d ago", "4w ago". */
export function formatRelativeTime(then: number, now = Date.now()): string {
  const elapsed = Math.max(0, now - then);
  if (elapsed < MINUTE) return "just now";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}m ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}h ago`;
  if (elapsed < WEEK) return `${Math.floor(elapsed / DAY)}d ago`;
  if (elapsed < 5 * WEEK) return `${Math.floor(elapsed / WEEK)}w ago`;

  const thenDate = new Date(then);
  const nowDate = new Date(now);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    ...(thenDate.getFullYear() === nowDate.getFullYear()
      ? {}
      : { year: "numeric" }),
  }).format(thenDate);
}
