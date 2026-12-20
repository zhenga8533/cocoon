/** Calendar ticks for a timeline that starts now and runs in seconds from now. */

const DAY = 86_400;

export interface Tick {
  /** Seconds from now. */
  seconds: number;
  label: string;
  /** The first tick of a new year (or month, for day ticks): drawn a little stronger. */
  major: boolean;
}

type Unit = "day" | "week" | "month" | "year";

/** Spacings to choose from, finest first, with roughly how long each is. */
const STEPS: { unit: Unit; every: number; approxDays: number }[] = [
  { unit: "day", every: 1, approxDays: 1 },
  { unit: "day", every: 2, approxDays: 2 },
  { unit: "week", every: 1, approxDays: 7 },
  { unit: "week", every: 2, approxDays: 14 },
  { unit: "month", every: 1, approxDays: 30.4 },
  { unit: "month", every: 3, approxDays: 91.3 },
  { unit: "month", every: 6, approxDays: 182.6 },
  { unit: "year", every: 1, approxDays: 365.2 },
  { unit: "year", every: 2, approxDays: 730.5 },
  { unit: "year", every: 5, approxDays: 1826 },
];

const dayMonth = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
const month = new Intl.DateTimeFormat("en", { month: "short" });
const monthYear = new Intl.DateTimeFormat("en", { month: "short", year: "numeric" });

/** The first boundary of `unit` after `date` (local time). */
function next(date: Date, unit: Unit, every: number): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  switch (unit) {
    case "day":
      d.setDate(d.getDate() + every);
      return d;
    case "week":
      // Weeks start on Monday.
      d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7) + (every - 1) * 7);
      return d;
    case "month":
      d.setDate(1);
      d.setMonth(d.getMonth() + every);
      return d;
    case "year":
      d.setMonth(0, 1);
      d.setFullYear(d.getFullYear() + every);
      return d;
  }
}

/** The first tick at or after `start`, aligned so months and years land on round numbers. */
function first(start: Date, unit: Unit, every: number): Date {
  const d = next(start, unit, 1);
  if (unit === "month") while (d.getMonth() % every !== 0) d.setMonth(d.getMonth() + 1);
  if (unit === "year") while (d.getFullYear() % every !== 0) d.setFullYear(d.getFullYear() + 1);
  return d;
}

/**
 * Ticks from `now` to `endSeconds`, spaced so that labels at least `minGap` pixels apart fit
 * `pxPerSecond`. Day and week ticks read "Mar 3"; month ticks "Mar", with the year on January;
 * year ticks "2027".
 */
export function timeTicks(now: Date, endSeconds: number, pxPerSecond: number, minGap = 72): Tick[] {
  const step = STEPS.find((s) => s.approxDays * DAY * pxPerSecond >= minGap) ?? {
    unit: "year" as const,
    every: 10,
    approxDays: 3652,
  };
  const ticks: Tick[] = [];
  let previous: Date | undefined;
  for (
    let at = first(now, step.unit, step.every);
    (at.getTime() - now.getTime()) / 1000 <= endSeconds;
    at = next(at, step.unit, step.every)
  ) {
    const newYear = previous !== undefined && at.getFullYear() !== previous.getFullYear();
    const newMonth = previous !== undefined && at.getMonth() !== previous.getMonth();
    let label: string;
    let major: boolean;
    switch (step.unit) {
      case "year":
        label = String(at.getFullYear());
        major = false;
        break;
      case "month":
        major = at.getMonth() === 0 || previous === undefined;
        label = major ? monthYear.format(at) : month.format(at);
        break;
      default: {
        const opening = previous === undefined;
        major = opening || newMonth;
        label =
          opening || newYear ? `${dayMonth.format(at)}, ${at.getFullYear()}` : dayMonth.format(at);
      }
    }
    ticks.push({ seconds: (at.getTime() - now.getTime()) / 1000, label, major });
    previous = at;
    if (ticks.length > 500) break;
  }
  return ticks;
}

const sameYearDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
const fullDate = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** "Mar 3" this year, "Mar 3, 2028" in another; "today" for anything before tomorrow. */
export function dateAt(now: Date, seconds: number): string {
  const at = new Date(now.getTime() + seconds * 1000);
  const tomorrow = next(now, "day", 1);
  if (at < tomorrow) return "today";
  return at.getFullYear() === now.getFullYear() ? sameYearDate.format(at) : fullDate.format(at);
}

const monthAndYear = new Intl.DateTimeFormat("en", { month: "short", year: "numeric" });

/** "Mar 2027": the month `seconds` from now falls in, for long spans where a day is too exact. */
export function monthAt(now: Date, seconds: number): string {
  return monthAndYear.format(new Date(now.getTime() + seconds * 1000));
}
