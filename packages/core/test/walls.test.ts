import type { Upgradable, UpgradeLevel } from "@cocoon/game-data";
import { describe, expect, it } from "vitest";
import { VillageExport } from "../src/villageExport";
import { wallCountsOf, wallUpgradeCost } from "../src/walls";

const level = (n: number, amount: number, either = false): UpgradeLevel => ({
  level: n,
  hallLevel: n,
  durationSeconds: 0,
  cost: [{ resource: "gold", amount }],
  ...(either ? { alternativeCost: [{ resource: "elixir", amount }] } : {}),
});

const wall: Upgradable = {
  id: 1_000_010,
  key: "wall",
  name: "Wall",
  kind: "building",
  village: "home",
  levels: [level(1, 50), level(2, 1_000), level(3, 5_000, true), level(4, 10_000, true)],
};

describe("wallUpgradeCost", () => {
  it("adds up every level each wall still needs", () => {
    const cost = wallUpgradeCost(
      wall,
      new Map([
        [1, 2],
        [3, 1],
      ]),
      4,
    );
    expect(cost.walls).toBe(3);
    // Two walls go 1 → 4 (three steps each), one goes 3 → 4.
    expect(cost.upgrades).toBe(7);
    expect(cost.fixed).toEqual({ gold: 2_000 });
    expect(cost.either).toEqual([{ resources: ["gold", "elixir"], amount: 2 * 15_000 + 10_000 }]);
  });

  it("counts walls not yet built from level 0", () => {
    const cost = wallUpgradeCost(wall, new Map([[0, 1]]), 2);
    expect(cost).toMatchObject({ walls: 1, upgrades: 2, fixed: { gold: 1_050 }, either: [] });
  });

  it("ignores walls already at or above the target", () => {
    const cost = wallUpgradeCost(
      wall,
      new Map([
        [4, 5],
        [2, 0],
      ]),
      3,
    );
    expect(cost).toEqual({ walls: 0, upgrades: 0, fixed: {}, either: [] });
  });

  it("refuses a target the wall cannot reach", () => {
    expect(() => wallUpgradeCost(wall, new Map([[3, 1]]), 9)).toThrow(RangeError);
  });
});

describe("wallCountsOf", () => {
  it("groups a village's walls by level", () => {
    const village = VillageExport.parse({
      buildings: [
        { data: wall.id, lvl: 3, cnt: 40 },
        { data: wall.id, lvl: 4, cnt: 10 },
        { data: wall.id, lvl: 3, cnt: 5 },
        { data: 1_000_001, lvl: 9 },
      ],
    });
    expect(wallCountsOf(wall, village)).toEqual(
      new Map([
        [3, 45],
        [4, 10],
      ]),
    );
  });
});
