import { describe, expect, it } from "vitest";
import { dateAt, timeTicks } from "./timeAxis";

const DAY = 86_400;
// Noon local time, so daylight saving changes can't move a tick across midnight.
const now = new Date(2026, 11, 20, 12, 0, 0);

describe("timeTicks", () => {
  it("uses days for a short span, with the year on the first tick", () => {
    const ticks = timeTicks(now, 14 * DAY, 100 / DAY);
    expect(ticks.slice(0, 3).map((t) => t.label)).toEqual(["Dec 21, 2026", "Dec 22", "Dec 23"]);
    expect(ticks[0]?.seconds).toBe(12 * 3_600);
    expect(ticks.find((t) => t.label.startsWith("Jan 1"))).toMatchObject({
      label: "Jan 1, 2027",
      major: true,
    });
  });

  it("uses months for about a year, naming the year on January", () => {
    const ticks = timeTicks(now, 365 * DAY, 1_000 / (365 * DAY));
    expect(ticks.slice(0, 3).map((t) => t.label)).toEqual(["Jan 2027", "Feb", "Mar"]);
  });

  it("uses years for long plans and keeps labels apart", () => {
    const pxPerSecond = 800 / (2_850 * DAY);
    const ticks = timeTicks(now, 2_850 * DAY, pxPerSecond);
    expect(ticks.map((t) => t.label)).toEqual([
      "2027",
      "2028",
      "2029",
      "2030",
      "2031",
      "2032",
      "2033",
      "2034",
    ]);
    for (const [a, b] of ticks.slice(1).map((t, i) => [ticks[i], t] as const)) {
      expect((b.seconds - (a?.seconds ?? 0)) * pxPerSecond >= 72).toBe(true);
    }
  });

  it("starts weeks on Monday", () => {
    const ticks = timeTicks(now, 40 * DAY, 15 / DAY);
    expect(ticks[0]?.label).toBe("Dec 21, 2026"); // a Monday
    expect(ticks[1]?.label).toBe("Dec 28");
  });
});

describe("dateAt", () => {
  it("says today, then dates, with the year only when it differs", () => {
    expect(dateAt(now, 3_600)).toBe("today");
    expect(dateAt(now, 2 * DAY)).toBe("Dec 22");
    expect(dateAt(now, 30 * DAY)).toBe("Jan 19, 2027");
  });
});
