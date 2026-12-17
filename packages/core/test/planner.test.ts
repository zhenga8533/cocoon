import type { GameDataBundle, Upgradable, UpgradeLevel } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { PlanError, planVillage, sumTotals } from "../src/planner";
import { createSampleVillage } from "../src/sampleVillage";
import { VillageExport } from "../src/villageExport";

const lvl = (
  level: number,
  hallLevel: number,
  durationSeconds = 0,
  cost: UpgradeLevel["cost"] = [],
): UpgradeLevel => ({ level, hallLevel, durationSeconds, cost });
const gold = (amount: number) => [{ resource: "gold" as const, amount }];

const item = (u: Omit<Upgradable, "village">): Upgradable => ({ village: "home", ...u });

// A made-up game small enough to check by hand.
const bundle: GameDataBundle = {
  fingerprint: "test",
  extractedAt: "2026-12-17T00:00:00Z",
  items: [
    item({
      id: 1,
      key: "town-hall",
      name: "Town Hall",
      kind: "building",
      levels: [lvl(1, 1), lvl(2, 1), lvl(3, 2)],
    }),
    item({
      id: 2,
      key: "cannon",
      name: "Cannon",
      kind: "building",
      countByHall: [1, 2, 2],
      levels: [lvl(1, 1, 60, gold(100)), lvl(2, 2, 120, gold(200)), lvl(3, 3, 240, gold(400))],
    }),
    item({
      id: 3,
      key: "wall",
      name: "Wall",
      kind: "building",
      countByHall: [0, 10, 20],
      levels: [lvl(1, 2, 0, gold(50)), lvl(2, 3, 0, gold(100))],
    }),
    item({
      id: 4,
      key: "builders-hut",
      name: "Builder's Hut",
      kind: "building",
      countByHall: [5, 5, 5],
      levels: [lvl(1, 1, 0, [{ resource: "gems", amount: 250 }])],
    }),
    item({
      id: 10,
      key: "archer",
      name: "Archer",
      kind: "troop",
      levels: [lvl(1, 1), lvl(2, 2, 3_600, [{ resource: "elixir", amount: 1_000 }]), lvl(3, 3)],
    }),
    item({
      id: 20,
      key: "barbarian-king",
      name: "Barbarian King",
      kind: "hero",
      levels: [lvl(1, 2), lvl(2, 2, 7_200, [{ resource: "darkElixir", amount: 5_000 }]), lvl(3, 3)],
    }),
    item({ id: 30, key: "lassi", name: "L.A.S.S.I", kind: "pet", levels: [lvl(1, 2)] }),
    item({
      id: 40,
      key: "giant-gauntlet",
      name: "Giant Gauntlet",
      kind: "equipment",
      levels: [lvl(1, 1), lvl(2, 2, 0, [{ resource: "shinyOre", amount: 100 }])],
    }),
  ],
};

const village = VillageExport.parse({
  buildings: [
    { data: 1, lvl: 2 },
    { data: 2, lvl: 1 },
    { data: 2, lvl: 1, timer: 30 },
    { data: 3, lvl: 1, cnt: 4 },
    { data: 4, lvl: 1, cnt: 2 },
  ],
  units: [{ data: 10, lvl: 1 }],
  heroes: [{ data: 20, lvl: 1 }],
  equipment: [
    { data: 40, lvl: 1 },
    { data: 999, lvl: 1 },
  ],
});

const plan = planVillage(bundle, village);
const itemPlan = (key: string) => plan.items.find((p) => p.item.key === key);

describe("planVillage", () => {
  it("reads the Town Hall and leaves its own upgrade out", () => {
    expect(plan.townHallLevel).toBe(2);
    expect(itemPlan("town-hall")).toBeUndefined();
  });

  it("plans each copy from its level, treating upgrades underway as done", () => {
    expect(itemPlan("cannon")).toMatchObject({
      maxLevel: 2,
      remaining: { cost: { gold: 200 }, durationSeconds: 120, upgrades: 1, done: 240, total: 360 },
    });
  });

  it("adds copies the Town Hall allows but the village hasn't built", () => {
    expect(itemPlan("wall")?.copies).toEqual([
      { level: 1, count: 4 },
      { level: 0, count: 6 },
    ]);
    expect(plan.categories.walls.cost).toEqual({ gold: 300 });
    expect(plan.categories.buildings.cost).toEqual({ gold: 200, gems: 750 });
  });

  it("only counts research items the export lists", () => {
    expect(itemPlan("archer")?.remaining.cost).toEqual({ elixir: 1_000 });
    expect(itemPlan("lassi")).toBeUndefined();
    expect(plan.categories.equipment.cost).toEqual({ shinyOre: 100 });
  });

  it("schedules builders around upgrades already underway", () => {
    expect(plan.builders.count).toBe(2);
    const [first, second] = plan.builders.schedule.builders;
    // Builder 0 is busy for 30s, so the long hero upgrade goes to builder 1.
    expect(second?.upgrades.map((u) => [u.key, u.startSeconds, u.endSeconds])).toEqual([
      ["barbarian-king", 0, 7_200],
    ]);
    expect(first?.upgrades.map((u) => [u.key, u.startSeconds, u.endSeconds])).toEqual([
      ["cannon", 30, 150],
    ]);
    expect(plan.builders.schedule.makespanSeconds).toBe(7_200);
    expect(plan.lab.makespanSeconds).toBe(3_600);
  });

  it("takes a builder count override", () => {
    expect(planVillage(bundle, village, { builders: 1 }).builders.schedule.makespanSeconds).toBe(
      7_350,
    );
  });

  it("reports ids the game data doesn't know", () => {
    expect(plan.unknownIds).toEqual([999]);
  });

  it("sums categories", () => {
    expect(sumTotals(plan, ["buildings", "walls"]).cost).toEqual({ gold: 500, gems: 750 });
  });

  it("needs a Town Hall", () => {
    expect(() => planVillage(bundle, VillageExport.parse({}))).toThrow(PlanError);
  });
});

describe("sample villages on the real game data", () => {
  const real = realBundle as GameDataBundle;
  it.each([6, 10, 14, 17])("plans a sample Town Hall %i village", (townHall) => {
    const sample = planVillage(real, createSampleVillage(real, townHall));
    expect(sample.townHallLevel).toBe(townHall);
    expect(sample.unknownIds).toEqual([]);
    expect(sumTotals(sample).upgrades).toBeGreaterThan(0);
    for (const totals of Object.values(sample.categories)) {
      expect(totals.done).toBeLessThanOrEqual(totals.total);
    }
    expect(sample.builders.schedule.makespanSeconds).toBeGreaterThan(0);
  });
});
