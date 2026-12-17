const UNITS = [
  ["d", 86_400],
  ["h", 3_600],
  ["m", 60],
  ["s", 1],
] as const;

/**
 * Formats seconds the way the game does: the two largest non-zero units, e.g. `3d 4h` or `12m 5s`.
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
    if (parts.length === maxUnits) break;
  }
  return parts.join(" ");
}
