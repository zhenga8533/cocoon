import { describe, expect, it } from "vitest";
import { formatDuration } from "../src/duration";

const DAY = 86_400;

describe("formatDuration", () => {
  it("shows the largest unit and the one after it", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(59)).toBe("59s");
    expect(formatDuration(3 * DAY + 4 * 3_600 + 5 * 60)).toBe("3d 4h");
  });

  it("stops at a zero unit rather than skipping it", () => {
    expect(formatDuration(DAY + 30)).toBe("1d");
    expect(formatDuration(DAY + 3_600 + 30)).toBe("1d 1h");
  });

  it("stays in days under a month, as the game does", () => {
    expect(formatDuration(29 * DAY + 5 * 3_600)).toBe("29d 5h");
  });

  it("uses months and years for long plans", () => {
    expect(formatDuration(45 * DAY)).toBe("1mo 14d");
    expect(formatDuration(365 * DAY)).toBe("1y");
    expect(formatDuration(20_526 * DAY + 23 * 3_600)).toBe("56y 2mo");
    expect(formatDuration(400 * DAY)).toBe("1y 1mo");
  });

  it("accepts a different number of units", () => {
    expect(formatDuration(90_061, 4)).toBe("1d 1h 1m 1s");
  });

  it("rejects negative and non-finite input", () => {
    expect(() => formatDuration(-1)).toThrow(RangeError);
    expect(() => formatDuration(Number.NaN)).toThrow(RangeError);
  });
});
