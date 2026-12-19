import { describe, expect, it } from "vitest";
import { isOutdated, storeVersion } from "../pipeline/appVersion.ts";

describe("storeVersion", () => {
  it("reads the version from an App Store lookup", () => {
    expect(storeVersion({ resultCount: 1, results: [{ version: "19.32.24", other: 1 }] })).toBe(
      "19.32.24",
    );
  });

  it("refuses answers without the game", () => {
    expect(() => storeVersion({ resultCount: 0, results: [] })).toThrow();
    expect(() => storeVersion({ results: [{ version: "<b>" }] })).toThrow();
  });
});

describe("isOutdated", () => {
  it("compares versions part by part", () => {
    expect(isOutdated("19.32.24", "19.32.24")).toBe(false);
    expect(isOutdated("19.32.24", "19.32.30")).toBe(true);
    expect(isOutdated("19.32.24", "19.100.1")).toBe(true);
    expect(isOutdated("19.32.24", "20.0")).toBe(true);
    expect(isOutdated("19.32.24", "19.32.9")).toBe(false);
  });

  it("asks for an update when the data's app version is unknown", () => {
    expect(isOutdated(undefined, "19.32.24")).toBe(true);
  });
});
