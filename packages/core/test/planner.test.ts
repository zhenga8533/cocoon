import type { GameDataBundle, Upgradable, UpgradeLevel } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import {
  type Plan,
  PlanError,
  type PlanOptions,
  planVillage,
  sumTotals,
  townHallLevelOf,
} from "../src/planner";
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
      levels: [lvl(1, 1), lvl(2, 1), lvl(3, 2, 1_000, gold(1_000))],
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
      id: 50,
      key: "lightning-spell",
      name: "Lightning Spell",
      kind: "spell",
      levels: [lvl(1, 3), lvl(2, 3, 600, [{ resource: "elixir", amount: 500 }])],
    }),
    item({
      id: 40,
      key: "giant-gauntlet",
      name: "Giant Gauntlet",
      kind: "equipment",
      levels: [lvl(1, 1), lvl(2, 2, 0, [{ resource: "shinyOre", amount: 100 }])],
    }),
  ],
  boosts: {
    builders: { factor: 10, durationSeconds: 3_600 },
    laboratory: { factor: 24, durationSeconds: 3_600 },
    petHouse: { factor: 24, durationSeconds: 3_600 },
  },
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
const itemPlan = (key: string, p: Plan = plan) => p.items.find((i) => i.item.key === key);
const upgrades = (p: Plan) =>
  Object.values(p.schedule.pools).flatMap((pool) => pool.workers.flatMap((w) => w.upgrades));
const upgrade = (p: Plan, id: string) => upgrades(p).find((u) => u.id === id);
/** Builder rows as [id, start, end], leaving out instant upgrades. */
const rows = (p: Plan) =>
  p.schedule.pools.builder.workers.map((w) =>
    w.upgrades
      .filter((u) => u.durationSeconds > 0)
      .map((u) => [u.id, u.startSeconds, u.endSeconds]),
  );

describe("planVillage at the current Town Hall", () => {
  it("reads the Town Hall and leaves its own upgrade out", () => {
    expect(plan).toMatchObject({ townHallLevel: 2, targetTownHall: 2, maxTownHall: 3 });
    expect(itemPlan("town-hall")).toBeUndefined();
    expect(plan.townHalls).toEqual([]);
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
    expect(plan.categories.buildings.cost).toEqual({ gold: 200 });
    // Builder's Huts cost gems alone: they're bought when the player chooses, not planned.
    expect(itemPlan("builders-hut")?.copies).toEqual([{ level: 1, count: 2 }]);
  });

  it("only counts research items the export lists", () => {
    expect(itemPlan("archer")?.remaining.cost).toEqual({ elixir: 1_000 });
    expect(itemPlan("lassi")).toBeUndefined();
    expect(itemPlan("lightning-spell")).toBeUndefined();
    expect(plan.categories.equipment.cost).toEqual({ shinyOre: 100 });
  });

  it("schedules builders around upgrades already underway, one task per level", () => {
    expect(plan.builders).toBe(2);
    expect(rows(plan)).toEqual([
      [
        ["cannon:1:0:2", 0, 30],
        ["cannon:0:0:2", 30, 150],
      ],
      [["barbarian-king:0:0:2", 0, 7_200]],
    ]);
    expect(upgrade(plan, "cannon:1:0:2")?.inProgress).toBe(true);
    expect(plan.schedule.pools.builder.makespanSeconds).toBe(7_200);
    expect(plan.schedule.pools.lab.makespanSeconds).toBe(3_600);
  });

  it("takes a builder count override", () => {
    expect(planVillage(bundle, village, { builders: 1 }).schedule.makespanSeconds).toBe(7_350);
  });

  it("reports ids the game data doesn't know", () => {
    expect(plan.unknownIds).toEqual([999]);
  });

  it("sums categories", () => {
    expect(sumTotals(plan, ["buildings", "walls"]).cost).toEqual({ gold: 500 });
  });

  it("reads the Town Hall level on its own", () => {
    expect(townHallLevelOf(bundle, village)).toBe(2);
    expect(townHallLevelOf(bundle, VillageExport.parse({}))).toBe(0);
  });

  it("needs a Town Hall", () => {
    expect(() => planVillage(bundle, VillageExport.parse({}))).toThrow(PlanError);
  });
});

describe("planVillage past the current Town Hall", () => {
  const next = planVillage(bundle, village, { targetTownHall: 3 });

  it("adds the Town Hall upgrade and the levels it unlocks", () => {
    expect(next.targetTownHall).toBe(3);
    expect(itemPlan("town-hall", next)).toMatchObject({
      maxLevel: 3,
      remaining: { cost: { gold: 1_000 }, durationSeconds: 1_000 },
    });
    expect(itemPlan("cannon", next)?.maxLevel).toBe(3);
    expect(upgrade(next, "cannon:0:0:3")?.after).toEqual(["cannon:0:0:2", "town-hall:3"]);
  });

  it("plans items a higher Town Hall unlocks, from that Town Hall", () => {
    expect(itemPlan("lightning-spell", next)?.copies).toEqual([
      { level: 1, count: 1, townHall: 3 },
    ]);
    expect(itemPlan("wall", next)?.copies).toEqual([
      { level: 1, count: 4 },
      { level: 0, count: 6 },
      { level: 0, count: 10, townHall: 3 },
    ]);
    const th = next.townHalls[0];
    expect(upgrade(next, "lightning-spell:0:0:2")?.startSeconds).toBe(th?.endSeconds);
  });

  it("maxes the current Town Hall first by default", () => {
    // The hero upgrade (0-7,200) is the last builder upgrade at Town Hall 2.
    expect(next.townHalls).toEqual([{ level: 3, startSeconds: 7_200, endSeconds: 8_200 }]);
  });

  it("starts the Town Hall on the first free builder when rushing", () => {
    const rush = planVillage(bundle, village, { targetTownHall: 3, strategy: "rush" });
    expect(rush.townHalls).toEqual([{ level: 3, startSeconds: 0, endSeconds: 1_000 }]);
    expect(rush.schedule.makespanSeconds).toBeLessThan(next.schedule.makespanSeconds);
  });

  it("clamps the target to the game's Town Halls", () => {
    expect(planVillage(bundle, village, { targetTownHall: 99 }).targetTownHall).toBe(3);
    expect(planVillage(bundle, village, { targetTownHall: 1 }).targetTownHall).toBe(2);
  });

  it("plans at least to the Town Hall already being upgraded", () => {
    const upgrading = VillageExport.parse({ buildings: [{ data: 1, lvl: 2, timer: 500 }] });
    const p = planVillage(bundle, upgrading);
    expect(p.targetTownHall).toBe(3);
    expect(p.townHalls).toEqual([{ level: 3, startSeconds: 0, endSeconds: 500 }]);
  });
});

describe("building requirements", () => {
  // The archer's level 2 needs Laboratory level 2, which takes 500 s to build.
  const withLab: GameDataBundle = {
    ...bundle,
    items: [
      ...bundle.items.map((i) =>
        i.key === "archer"
          ? {
              ...i,
              levels: i.levels.map((l) =>
                l.level === 2 ? { ...l, requires: { id: 5, level: 2 } } : l,
              ),
            }
          : i,
      ),
      item({
        id: 5,
        key: "laboratory",
        name: "Laboratory",
        kind: "building",
        countByHall: [1, 1, 1],
        levels: [lvl(1, 1), lvl(2, 2, 500, gold(10))],
      }),
    ],
  };
  const withBuildings = (lab: object) =>
    VillageExport.parse({ ...village, buildings: [...village.buildings, lab] });

  it("waits for the building level research needs", () => {
    const p = planVillage(withLab, withBuildings({ data: 5, lvl: 1 }));
    expect(upgrade(p, "archer:0:0:2")?.after).toEqual(["laboratory:0:0:2"]);
    expect(upgrade(p, "archer:0:0:2")?.startSeconds).toBe(
      upgrade(p, "laboratory:0:0:2")?.endSeconds,
    );
  });

  it("waits for a building upgrade already underway", () => {
    const p = planVillage(withLab, withBuildings({ data: 5, lvl: 1, timer: 200 }));
    expect(upgrade(p, "archer:0:0:2")?.after).toEqual(["laboratory:0:0:2"]);
    expect(upgrade(p, "archer:0:0:2")?.startSeconds).toBe(200);
  });

  it("doesn't wait when the building is there already", () => {
    const p = planVillage(withLab, withBuildings({ data: 5, lvl: 2 }));
    expect(upgrade(p, "archer:0:0:2")?.after).toEqual([]);
    expect(upgrade(p, "archer:0:0:2")?.startSeconds).toBe(0);
  });
});

// One Gold Storage holding 500, upgradable (100 s, 100 gold) to hold 1,000; the next Town Hall
// costs 1,000. Income is 10 gold a second.
const storages: GameDataBundle = {
  fingerprint: "test",
  extractedAt: "2026-12-17T00:00:00Z",
  items: [
    item({
      id: 1,
      key: "town-hall",
      name: "Town Hall",
      kind: "building",
      levels: [lvl(1, 1), lvl(2, 1), lvl(3, 2, 1_000, gold(1_000))],
    }),
    item({
      id: 6,
      key: "gold-storage",
      name: "Gold Storage",
      kind: "building",
      countByHall: [1, 1, 1],
      levels: [
        { ...lvl(1, 1), storage: { gold: 500 } },
        { ...lvl(2, 2, 100, gold(100)), storage: { gold: 1_000 } },
      ],
    }),
  ],
};
const small = VillageExport.parse({
  buildings: [
    { data: 1, lvl: 2 },
    { data: 6, lvl: 1 },
  ],
});
const storageOptions = {
  targetTownHall: 3,
  strategy: "rush" as const,
  builders: 2,
  budget: { gold: { stored: 0, perDay: 10 * 86_400 } },
};

describe("storage caps", () => {
  it("reads what the storages hold now", () => {
    expect(planVillage(storages, small, storageOptions).storageCapacity).toEqual({ gold: 500 });
  });

  it("waits for bigger storages before saving for an upgrade that costs more", () => {
    const p = planVillage(storages, small, storageOptions);
    // The storage upgrade is paid at 10 s and done at 110 s. Savings fill the 500 by 60 s and
    // stay there until it's done, then reach 1,000 at 160 s.
    expect(upgrade(p, "gold-storage:0:0:2")).toMatchObject({
      startSeconds: 10,
      endSeconds: 110,
      capacity: [{ resource: "gold", amount: 500 }],
    });
    expect(p.townHalls).toEqual([{ level: 3, startSeconds: 160, endSeconds: 1_160 }]);
  });
});

describe("Books and Hammers", () => {
  it("does the longest upgrades instantly and lists them", () => {
    const p = planVillage(bundle, village, { magicItems: { hammerOfHeroes: 1 } });
    expect(p.magicItemsUsed).toHaveLength(1);
    const [used] = p.magicItemsUsed;
    expect(used).toMatchObject({ kind: "hero", magicItem: "hammerOfHeroes", durationSeconds: 0 });
    expect(used?.cost).toEqual([]);
    expect(upgrade(p, used?.id ?? "")).toMatchObject({ durationSeconds: 0 });
    expect(p.schedule.makespanSeconds).toBeLessThanOrEqual(plan.schedule.makespanSeconds);
  });

  it("lets a hammered Town Hall skip saving up for it", () => {
    const p = planVillage(storages, small, {
      ...storageOptions,
      magicItems: { hammerOfBuilding: 1 },
    });
    expect(p.magicItemsUsed.map((t) => t.key)).toEqual(["town-hall"]);
    expect(p.townHalls).toEqual([{ level: 3, startSeconds: 0, endSeconds: 0 }]);
  });
});

describe("planVillage boosts and budget", () => {
  it("takes Gold Pass style time reductions off new upgrades", () => {
    const p = planVillage(bundle, village, { timeReduction: { builder: 0.5 } });
    expect(p.categories.heroes.durationSeconds).toBe(3_600);
    expect(upgrade(p, "barbarian-king:0:0:2")?.endSeconds).toBe(3_600);
    expect(upgrade(p, "cannon:1:0:2")?.endSeconds).toBe(30); // underway: unchanged
  });

  it("speeds workers up with potions", () => {
    const p = planVillage(bundle, village, { potions: { builder: 1, lab: 1 } });
    // 7,200s of work at 10x takes 720s; 3,600s of research at 24x takes 150s.
    expect(upgrade(p, "barbarian-king:0:0:2")?.endSeconds).toBe(720);
    expect(p.schedule.pools.lab.makespanSeconds).toBe(150);
    expect(p.potionsKnown).toBe(true);
  });

  it("ignores potions when the game data doesn't know them", () => {
    const p = planVillage({ ...bundle, boosts: undefined }, village, { potions: { builder: 3 } });
    expect(p.potionsKnown).toBe(false);
    expect(p.schedule.pools.builder.makespanSeconds).toBe(7_200);
  });

  it("waits for income to cover each upgrade", () => {
    const p = planVillage(bundle, village, { budget: { gold: { stored: 0, perDay: 86_400 } } });
    // One gold a second: the cannon's 200 gold is there at 200s.
    expect(upgrade(p, "cannon:0:0:2")?.startSeconds).toBe(200);
  });
});

describe("rush check", () => {
  it("measures the village against the Town Hall below its own", () => {
    expect(plan.rush).toMatchObject({ townHallLevel: 1, rushed: 0, items: [] });
  });

  it("finds copies below the previous Town Hall's max", () => {
    const rushed = planVillage(
      bundle,
      VillageExport.parse({
        buildings: [
          { data: 1, lvl: 3 },
          { data: 2, lvl: 1, cnt: 2 },
        ],
      }),
    );
    expect(rushed.rush?.townHallLevel).toBe(2);
    expect(rushed.rush?.categories.buildings).toEqual({ done: 120, total: 360 });
    expect(rushed.rush?.rushed).toBeCloseTo(2 / 3);
    expect(rushed.rush?.items.map((i) => [i.item.key, i.lowestLevel, i.copiesBelow])).toEqual([
      ["cannon", 1, 2],
      ["wall", 0, 10], // listed, but walls don't count towards the score
    ]);
  });

  it("has nothing to measure at Town Hall 1", () => {
    const first = planVillage(bundle, VillageExport.parse({ buildings: [{ data: 1, lvl: 1 }] }));
    expect(first.rush).toBeNull();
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
    expect(sample.schedule.makespanSeconds).toBeGreaterThan(0);
    expect(sample.schedule.unscheduled).toEqual([]);
    expect(sample.rush?.rushed).toBeGreaterThan(0);
  });

  it("plans guardians on the builders, from the export's guardians list", () => {
    const id = (key: string) => real.items.find((i) => i.key === key)?.id ?? 0;
    const village = VillageExport.parse({
      buildings: [{ data: id("town-hall"), lvl: 18 }],
      guardians: [
        { data: id("longshot"), lvl: 2, timer: 86_400 },
        { data: id("smasher"), lvl: 1 },
      ],
    });
    const plan = planVillage(real, village);
    expect(plan.unknownIds).toEqual([]);
    const longshot = plan.items.find((i) => i.item.key === "longshot");
    expect(longshot).toMatchObject({ category: "guardians", maxLevel: 5 });
    // The upgrade to level 3 is underway: levels 4 and 5 are left to pay for.
    expect(longshot?.remaining.upgrades).toBe(2);
    expect(plan.items.find((i) => i.item.key === "smasher")?.maxLevel).toBe(5);
    // Not in the export: not unlocked yet, and no higher Town Hall unlocks it.
    expect(plan.items.some((i) => i.item.key === "logger")).toBe(false);
    const builderTasks = plan.schedule.pools.builder.workers.flatMap((w) => w.upgrades);
    // Longshot: the upgrade underway and two more; Smasher: four.
    expect(builderTasks.filter((t) => t.category === "guardians")).toHaveLength(1 + 2 + 4);
  });

  it("puts the village's helpers to work every day", () => {
    const id = (key: string) => real.items.find((i) => i.key === key)?.id ?? 0;
    const [apprentice, assistant] = real.helpers ?? [];
    const base = createSampleVillage(real, 14);
    const village = { ...base, helpers: [] };
    const helped = {
      ...base,
      helpers: [
        { data: apprentice?.id ?? 0, lvl: 8 },
        { data: assistant?.id ?? 0, lvl: 9, helper_cooldown: 3_600 },
      ],
    };
    expect(id("town-hall")).toBeGreaterThan(0);
    const without = planVillage(real, village);
    const withHelpers = planVillage(real, helped);
    const helper = (name: string, pool: string, level: number, maxLevel: number) => ({
      id: (real.helpers ?? []).find((h) => h.name === name)?.id,
      name,
      level,
      exportLevel: level,
      maxLevel,
      pool,
      secondsPerDay: level * 3_600,
    });
    expect(withHelpers.helpers).toEqual([
      helper("Builder's Apprentice", "builder", 8, 8),
      helper("Lab Assistant", "lab", 9, 10),
    ]);
    // Without them in the export, they're listed at level 0 and do nothing.
    expect(without.helpers.map((h) => [h.level, h.maxLevel])).toEqual([
      [0, 8],
      [0, 10],
    ]);
    const builderDays = (p: Plan) => p.schedule.pools.builder.makespanSeconds;
    const labDays = (p: Plan) => p.schedule.pools.lab.makespanSeconds;
    expect(builderDays(withHelpers)).toBeLessThan(builderDays(without));
    expect(labDays(withHelpers)).toBeLessThan(labDays(without));
    // The Lab Assistant takes 9 hours a day off a lab that is busy all along.
    const labWork = labDays(without);
    expect(labDays(withHelpers)).toBeCloseTo((labWork * 24) / 33, -5);
    // Switched off, the plan is as if they weren't there, but still lists them.
    const off = planVillage(real, helped, { helpers: false });
    expect(builderDays(off)).toBe(builderDays(without));
    expect(off.helpers).toHaveLength(2);
  });

  it("takes helper levels from the plan's settings over the export's", () => {
    const [apprentice, assistant] = real.helpers ?? [];
    const base = createSampleVillage(real, 14);
    const village = { ...base, helpers: [{ data: apprentice?.id ?? 0, lvl: 8 }] };
    const chosen = planVillage(real, village, {
      // None for the apprentice; above what Town Hall 14 allows for the assistant.
      helperLevels: { [apprentice?.id ?? 0]: 0, [assistant?.id ?? 0]: 99 },
    });
    expect(chosen.helpers.map((h) => [h.name, h.level, h.exportLevel])).toEqual([
      ["Builder's Apprentice", 0, 8],
      ["Lab Assistant", 10, 0],
    ]);
    expect(chosen.boosts.some((b) => b.name === "Builder's Apprentice")).toBe(false);
    expect(chosen.boosts.some((b) => b.name === "Lab Assistant")).toBe(true);
  });

  it("plans from Town Hall 6 to the highest one", () => {
    const started = Date.now();
    const sample = planVillage(real, createSampleVillage(real, 6), {
      targetTownHall: Number.POSITIVE_INFINITY,
      budget: { gold: { stored: 1e6, perDay: 5e6 }, elixir: { stored: 1e6, perDay: 5e6 } },
    });
    const elapsed = Date.now() - started;
    expect(sample.targetTownHall).toBe(sample.maxTownHall);
    expect(sample.townHalls).toHaveLength(sample.maxTownHall - 6);
    const ends = sample.townHalls.map((t) => t.endSeconds ?? Number.NaN);
    expect(ends).toEqual(ends.toSorted((a, b) => a - b));
    expect(sample.schedule.unscheduled).toEqual([]);
    expect(elapsed).toBeLessThan(2_000);
  });
});

describe("the Builder Base on the real game data", () => {
  const real = realBundle as GameDataBundle;
  const id = (key: string) => real.items.find((i) => i.key === key)?.id ?? 0;

  it("plans the Builder Base from its own lists, with its own hall and Star Laboratory", () => {
    // A Town Hall 12 sample has Builder Hall 7, past the second stage.
    const village = createSampleVillage(real, 12);
    const plan = planVillage(real, village, {
      village: "builderBase",
      magicItems: { bookOfEverything: 3 },
      potions: { builder: 5 },
    });
    expect(plan.village).toBe("builderBase");
    expect(plan.townHallLevel).toBe(7);
    expect(plan.maxTownHall).toBe(10);
    expect(plan.unknownIds).toEqual([]);
    expect(plan.items.every((i) => i.item.village === "builderBase")).toBe(true);
    expect(sumTotals(plan).upgrades).toBeGreaterThan(0);
    expect(plan.schedule.unscheduled).toEqual([]);
    // The Master Builder and O.T.T.O.
    expect(plan.builders).toBe(2);
    const lab = plan.schedule.pools.lab.workers.flatMap((w) => w.upgrades);
    expect(lab.length).toBeGreaterThan(0);
    expect(lab.every((t) => t.kind === "troop" && t.key.endsWith("-bb"))).toBe(true);
    // Rush checks, helpers, potions, Books and Hammers are the home village's.
    expect(plan.rush).toBeNull();
    expect(plan.helpers).toEqual([]);
    expect(plan.magicItemsUsed).toEqual([]);
    expect(plan.potionsKnown).toBe(false);
  });

  it("keeps wall levels that take gold or elixir apart in both villages", () => {
    const wallsOf = (village: "home" | "builderBase", resources: string[]) => {
      // Walls start at level 1 here, below the level from which elixir pays for them too.
      const sample = createSampleVillage(real, 12);
      const wall = real.items.find((i) => i.key === (village === "home" ? "wall" : "wall-bb"));
      const side = village === "home" ? "buildings" : "buildings2";
      const lowWalls = {
        ...sample,
        [side]: sample[side].map((b) => (b.data === wall?.id ? { ...b, lvl: 1 } : b)),
      };
      const walls = planVillage(real, lowWalls, { village }).categories.walls;
      const firstEither = wall?.levels.find((l) => l.alternativeCost)?.level ?? 0;
      expect(firstEither).toBeGreaterThan(2);
      // Below that level gold alone pays; from it on, either does.
      expect(walls.cost[resources[0] as "gold"]).toBeGreaterThan(0);
      expect(walls.cost[resources[1] as "elixir"]).toBeUndefined();
      expect(walls.either).toHaveLength(1);
      expect(walls.either[0]?.resources).toEqual(resources);
      expect(walls.either[0]?.amount).toBeGreaterThan(0);
    };
    wallsOf("home", ["gold", "elixir"]);
    wallsOf("builderBase", ["builderGold", "builderElixir"]);
  });

  it("leaves the Builder Base out of the home village's plan", () => {
    const plan = planVillage(real, createSampleVillage(real, 12));
    expect(plan.village).toBe("home");
    expect(plan.items.every((i) => i.item.village === "home")).toBe(true);
    expect(plan.unknownIds).toEqual([]);
  });

  it("brings O.T.T.O's Outpost in with the Builder Hall that unlocks the second stage", () => {
    const village = VillageExport.parse({
      buildings: [{ data: id("town-hall"), lvl: 10 }],
      buildings2: [{ data: id("builder-hall-bb"), lvl: 5 }],
    });
    const plan = planVillage(real, village, { village: "builderBase", targetTownHall: 6 });
    expect(plan.builders).toBe(1);
    expect(plan.townHalls).toHaveLength(1);
    const outpost = plan.items.find((i) => i.item.key === "ottos-outpost-bb");
    expect(outpost?.copies).toEqual([{ level: 1, count: 1, townHall: 6 }]);
    const tasks = plan.schedule.pools.builder.workers.flatMap((w) => w.upgrades);
    const hall = tasks.find((t) => t.key === "builder-hall-bb" && t.level === 6);
    const firstOutpost = tasks.find((t) => t.key === "ottos-outpost-bb" && t.level === 2);
    expect(hall).toBeDefined();
    expect(firstOutpost?.startSeconds).toBeGreaterThanOrEqual(hall?.endSeconds ?? Infinity);
  });

  it("needs a Builder Base", () => {
    const village = VillageExport.parse({ buildings: [{ data: id("town-hall"), lvl: 3 }] });
    expect(() => planVillage(real, village, { village: "builderBase" })).toThrow(PlanError);
  });
});

describe("the Clock Tower", () => {
  const real = realBundle as GameDataBundle;
  const id = (key: string) => real.items.find((i) => i.key === key)?.id ?? 0;
  const village = (clockTower: number, cooldown?: number) =>
    VillageExport.parse({
      buildings: [{ data: id("town-hall"), lvl: 12 }],
      buildings2: [
        { data: id("builder-hall-bb"), lvl: 6 },
        { data: id("star-laboratory-bb"), lvl: 5 },
        { data: id("builder-barracks-bb"), lvl: 6 },
        ...(clockTower ? [{ data: id("clock-tower-bb"), lvl: clockTower }] : []),
      ],
      units2: [{ data: id("raged-barbarian-bb"), lvl: 10 }],
      ...(cooldown === undefined ? {} : { boosts: { clocktower_cooldown: cooldown } }),
    });
  const plan = (v: VillageExport, options: PlanOptions = {}) =>
    planVillage(real, v, { village: "builderBase", ...options });
  const builders = (p: Plan) => p.schedule.pools.builder.makespanSeconds;
  const lab = (p: Plan) => p.schedule.pools.lab.makespanSeconds;

  it("boosts the builders and Star Laboratory each time it's ready", () => {
    const off = plan(village(5, 3_600), { clockTower: false });
    const on = plan(village(5, 3_600));
    expect(on.clockTower).toEqual({
      level: 5,
      factor: 10,
      boostSeconds: 22 * 60,
      cooldownSeconds: 22 * 3_600,
      readyInSeconds: 3_600,
    });
    expect(off.clockTower?.level).toBe(5);
    expect(builders(on)).toBeLessThan(builders(off));
    expect(lab(on)).toBeLessThan(lab(off));
    // Each boost of 22 minutes at ten times the speed does 198 minutes of work in 22: about 176
    // minutes saved in every 22 hours 22 minutes, on a worker busy all along.
    const period = 22 * 3_600 + 22 * 60;
    const saved = 9 * 22 * 60;
    expect(lab(on)).toBeCloseTo((lab(off) * period) / (period + saved), -5);
  });

  it("drinks Clock Tower Potions from now, before the next free boost", () => {
    const free = plan(village(5, 0));
    const potions = plan(village(5, 0), { clockTowerPotions: 10 });
    // Ten potions: 300 minutes at ten times the speed, 45 hours of work in 5.
    expect(builders(free) - builders(potions)).toBeGreaterThan(30 * 3_600);
  });

  it("does nothing before it's built, and nothing at home", () => {
    const none = plan(village(0));
    expect(none.clockTower).toBeNull();
    expect(builders(plan(village(0), { clockTowerPotions: 2 }))).toBe(builders(none));
    expect(planVillage(real, village(5)).clockTower).toBeNull();
  });
});

describe("supercharges", () => {
  const real = realBundle as GameDataBundle;
  const id = (key: string) => real.items.find((i) => i.key === key)?.id ?? 0;
  const village = (townHall: number, ...buildings: VillageExport["buildings"]) =>
    VillageExport.parse({ buildings: [{ data: id("town-hall"), lvl: townHall }, ...buildings] });
  const tasks = (p: Plan, key: string) => upgrades(p).filter((t) => t.key === key);

  it("plans them for buildings at their top level, after the export's own", () => {
    const p = planVillage(real, village(17, { data: id("monolith"), lvl: 4, supercharge: 1 }));
    const monolith = itemPlan("monolith", p);
    expect(monolith).toMatchObject({ maxLevel: 4, maxSupercharge: 2 });
    expect(monolith?.copies).toEqual([{ level: 4, count: 1, supercharge: 1 }]);
    expect(monolith?.remaining.upgrades).toBe(1);
    expect(monolith?.remaining.cost).toEqual({ darkElixir: 200_000 });
    expect(tasks(p, "monolith")).toMatchObject([
      { level: 4, supercharge: 2, durationSeconds: 604_800, noMagicItems: true },
    ]);
  });

  it("counts a supercharge underway as paid for", () => {
    const p = planVillage(
      real,
      village(17, { data: id("monolith"), lvl: 4, supercharge: 1, timer: 3_600 }),
    );
    expect(itemPlan("monolith", p)?.remaining.upgrades).toBe(0);
    expect(tasks(p, "monolith")).toMatchObject([
      { level: 4, supercharge: 2, durationSeconds: 3_600, inProgress: true },
    ]);
  });

  it("plans them past a Town Hall upgrade only at the new top level, after that Town Hall", () => {
    const p = planVillage(real, village(17, { data: id("monolith"), lvl: 4, supercharge: 2 }), {
      targetTownHall: 18,
    });
    // Level 5 clears the two supercharges, which are done again on top of it.
    expect(itemPlan("monolith", p)).toMatchObject({ maxLevel: 5, maxSupercharge: 2 });
    expect(itemPlan("monolith", p)?.remaining.upgrades).toBe(3);
    const planned = tasks(p, "monolith");
    expect(planned.map((t) => [t.level, t.supercharge])).toEqual([
      [5, undefined],
      [5, 1],
      [5, 2],
    ]);
    const townHall = upgrades(p).find((t) => t.key === "town-hall");
    for (const t of planned)
      expect(t.startSeconds).toBeGreaterThanOrEqual(townHall?.endSeconds ?? 0);
    // The Town Hall doesn't wait for supercharges.
    expect(p.schedule.unscheduled).toEqual([]);
  });

  it("leaves supercharges to the builders when Books and Hammers are spent", () => {
    const p = planVillage(real, village(17, { data: id("monolith"), lvl: 4 }), {
      magicItems: { bookOfBuilding: 5, hammerOfBuilding: 5 },
    });
    expect(p.magicItemsUsed.filter((t) => t.key === "monolith")).toEqual([]);
    expect(tasks(p, "monolith").every((t) => t.durationSeconds > 0)).toBe(true);
  });
});

describe("the plan's boosts", () => {
  const real = realBundle as GameDataBundle;

  it("lists potions as one stretch, and each helper stint on its worker", () => {
    const [apprentice] = real.helpers ?? [];
    const village = {
      ...createSampleVillage(real, 14),
      helpers: [{ data: apprentice?.id ?? 0, lvl: 8, helper_cooldown: 7_200 }],
    };
    const p = planVillage(real, village, { potions: { builder: 3, lab: 1 } });
    const potion = real.boosts?.builders;
    expect(p.boosts.filter((b) => b.source === "potion")).toEqual([
      {
        source: "potion",
        pool: "builder",
        startSeconds: 0,
        durationSeconds: 3 * (potion?.durationSeconds ?? 0),
        factor: potion?.factor,
        count: 3,
      },
      expect.objectContaining({ source: "potion", pool: "lab", count: 1 }),
    ]);
    const stints = p.boosts.filter((b) => b.source === "helper");
    expect(stints.length).toBeGreaterThan(10);
    expect(stints[0]).toMatchObject({
      name: "Builder's Apprentice",
      pool: "builder",
      worker: 0,
      startSeconds: 7_200,
    });
    // Only while there's work: none after the builders are done.
    const done = p.schedule.pools.builder.makespanSeconds;
    expect(stints.every((b) => b.startSeconds < done)).toBe(true);
    expect(p.boosts.map((b) => b.startSeconds)).toEqual(
      p.boosts.map((b) => b.startSeconds).toSorted((a, b) => a - b),
    );
    // Switched off, helpers are listed but don't boost.
    expect(planVillage(real, village, { helpers: false }).boosts).toEqual([]);
  });

  it("lists the Clock Tower's boosts and potions for the builders and Star Laboratory", () => {
    const id = (key: string) => real.items.find((i) => i.key === key)?.id ?? 0;
    const village = VillageExport.parse({
      buildings: [{ data: id("town-hall"), lvl: 12 }],
      buildings2: [
        { data: id("builder-hall-bb"), lvl: 6 },
        { data: id("star-laboratory-bb"), lvl: 5 },
        { data: id("clock-tower-bb"), lvl: 5 },
      ],
      units2: [{ data: id("raged-barbarian-bb"), lvl: 10 }],
    });
    const p = planVillage(real, village, { village: "builderBase", clockTowerPotions: 2 });
    const potions = p.boosts.filter((b) => b.source === "clockTowerPotion");
    expect(potions.map((b) => [b.pool, b.count, b.startSeconds])).toEqual([
      ["builder", 2, 0],
      ["lab", 2, 0],
    ]);
    const free = p.boosts.filter((b) => b.source === "clockTower");
    expect(free.length).toBeGreaterThan(0);
    expect(free[0]?.startSeconds).toBe(2 * (real.clockTower?.potionSeconds ?? 0));
  });
});
