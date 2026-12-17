import { describe, expect, it } from "vitest";
import { formatDuration } from "../src/duration";

describe("formatDuration", () => {
  it("shows the two largest units", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(59)).toBe("59s");
    expect(formatDuration(3 * 86_400 + 4 * 3_600 + 5 * 60)).toBe("3d 4h");
    expect(formatDuration(86_400 + 30)).toBe("1d 30s");
  });

  it("accepts a different number of units", () => {
    expect(formatDuration(90_061, 4)).toBe("1d 1h 1m 1s");
  });

  it("rejects negative and non-finite input", () => {
    expect(() => formatDuration(-1)).toThrow(RangeError);
    expect(() => formatDuration(Number.NaN)).toThrow(RangeError);
  });
});
