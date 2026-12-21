import type { GameDataBundle } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { gemsForResource, gemsOnScale, gemsToFinish } from "../src/gems";

const real = realBundle as GameDataBundle;
const scale = [
  { at: 60, gems: 1 },
  { at: 3_600, gems: 20 },
  { at: 86_400, gems: 260 },
];

describe("gemsOnScale", () => {
  it("prices the stated points, and the line between them", () => {
    expect(gemsOnScale(scale, 3_600)).toBe(20);
    expect(gemsOnScale(scale, 86_400)).toBe(260);
    // Halfway between an hour and a day: halfway between 20 and 260.
    expect(gemsOnScale(scale, (3_600 + 86_400) / 2)).toBe(140);
  });

  it("charges the first point's price for less, and nothing for nothing", () => {
    expect(gemsOnScale(scale, 1)).toBe(1);
    expect(gemsOnScale(scale, 0)).toBe(0);
    expect(gemsOnScale(scale, -5)).toBe(0);
    expect(gemsOnScale(scale, Number.NaN)).toBe(0);
  });

  it("carries on past the last point, along the last stretch or in proportion", () => {
    expect(gemsOnScale(scale, 86_400 + (86_400 - 3_600))).toBe(500);
    expect(gemsOnScale([{ at: 1, gems: 3 }], 10)).toBe(30);
  });
});

describe("gem prices from the real game data", () => {
  it("prices time in each village", () => {
    expect(gemsToFinish(real, 3_600)).toBe(20);
    expect(gemsToFinish(real, 86_400, "builderBase")).toBe(260);
    expect(gemsToFinish(real, 7 * 86_400)).toBe(1_000);
  });

  it("prices resources by their own scale", () => {
    expect(gemsForResource(real, "gold", 1_000_000)).toBe(250);
    expect(gemsForResource(real, "builderElixir", 1_000_000)).toBe(500);
    expect(gemsForResource(real, "darkElixir", 10_000)).toBe(250);
    expect(gemsForResource(real, "starryOre", 10)).toBe(200);
    expect(gemsForResource(real, "gems", 10)).toBeNull();
  });

  it("says when the game data has no prices", () => {
    const { gemPrices: _none, ...old } = real;
    expect(gemsToFinish(old, 60)).toBeNull();
  });
});
