const DAY = 86_400;
const YEAR = 365 * DAY;

const UNITS = [
  ["y", YEAR],
  // A twelfth of a year, so twelve months make a year exactly.
  ["mo", YEAR / 12],
  ["d", DAY],
  ["h", 3_600],
  ["m", 60],
  ["s", 1],
] as const;

/**
 * Formats seconds the way the game does, in the largest unit and the ones right after it:
 * `3d 4h`, `12m 5s`, and for long plans `4mo 12d` or `2y 3mo`. A zero unit ends it (`1d`, not
 * `1d 30s`), so the parts always read as one rounded amount. Under a month stays in days, as the
 * game shows upgrade times.
 */
export function formatDuration(totalSeconds: number, maxUnits = 2): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    throw new RangeError(`duration must be a non-negative finite number, got ${totalSeconds}`);
  }
  let remaining = Math.round(totalSeconds);
  if (remaining === 0) return "0s";

  const parts: string[] = [];
  for (const [label, size] of UNITS) {
    const amount = Math.floor(remaining / size);
    remaining -= amount * size;
    if (amount > 0) parts.push(`${amount}${label}`);
    else if (parts.length > 0) break;
    if (parts.length === maxUnits) break;
  }
  return parts.join(" ");
}
