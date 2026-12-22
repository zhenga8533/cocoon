import type { GameDataBundle, Upgradable, UpgradeLevel } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import {
  advanceVillage,
  availableUpgrades,
  exportTime,
  finishUpgrade,
  startUpgrade,
  TrackerError,
  upgradesUnderway,
  workerStatus,
} from "../src/tracker";
import { VillageExport } from "../src/villageExport";

const lvl = (level: number, durationSeconds = 0): UpgradeLevel => ({
  level,
  hallLevel: 1,
  durationSeconds,
  cost: [],
});
const item = (u: Omit<Upgradable, "village">): Upgradable => ({ village: "home", ...u });

const bundle: GameDataBundle = {
  fingerprint: "test",
  extractedAt: "2026-12-17T00:00:00Z",
  items: [
    item({
      id: 1,
      key: "town-hall",
      name: "Town Hall",
      kind: "building",
      levels: [lvl(1), lvl(2, 600)],
    }),
    item({
      id: 2,
      key: "cannon",
      name: "Cannon",
      kind: "building",
      levels: [lvl(1, 60), lvl(2, 1_000), lvl(3, 2_000)],
    }),
    item({ id: 3, key: "wall", name: "Wall", kind: "building", levels: [lvl(1), lvl(2), lvl(3)] }),
    item({ id: 10, key: "archer", name: "Archer", kind: "troop", levels: [lvl(1), lvl(2, 3_600)] }),
    item({ id: 30, key: "lassi", name: "L.A.S.S.I", kind: "pet", levels: [lvl(1), lvl(2, 500)] }),
  ],
};

const village = (changes: Partial<VillageExport> = {}): VillageExport => ({
  timestamp: 1_000,
  buildings: [
    { data: 1, lvl: 1, cnt: 1 },
    { data: 2, lvl: 1, cnt: 3 },
    { data: 3, lvl: 1, cnt: 50 },
  ],
  traps: [],
  units: [{ data: 10, lvl: 1 }],
  siege_machines: [],
  spells: [],
  heroes: [],
  pets: [{ data: 30, lvl: 1, timer: 300 }],
  equipment: [],
  guardians: [],
  buildings2: [],
  traps2: [],
  units2: [],
  heroes2: [],
  helpers: [],
  ...changes,
});

describe("exportTime", () => {
  it("reads seconds, and milliseconds as seconds", () => {
    expect(exportTime(village({ timestamp: 1_700_000_000 }))).toBe(1_700_000_000);
    expect(exportTime(village({ timestamp: 1_700_000_000_123 }))).toBe(1_700_000_000);
    expect(exportTime(village({ timestamp: undefined }))).toBeUndefined();
  });
});

describe("advanceVillage", () => {
  it("runs helpers' rest down, to nothing once it's over", () => {
    const start = village({
      helpers: [
        { data: 93_000_000, lvl: 3, helper_cooldown: 500 },
        { data: 93_000_001, lvl: 2, helper_cooldown: 100 },
        { data: 93_000_002, lvl: 1 },
      ],
    });
    const { village: now } = advanceVillage(bundle, start, 1_000, 1_200);
    expect(now.helpers).toEqual([
      { data: 93_000_000, lvl: 3, helper_cooldown: 300 },
      { data: 93_000_001, lvl: 2, helper_cooldown: 0 },
      { data: 93_000_002, lvl: 1 },
    ]);
  });

  it("runs timers down and finishes the ones that run out", () => {
    const start = village({
      buildings: [
        { data: 1, lvl: 1, cnt: 1 },
        { data: 2, lvl: 1, cnt: 2 },
        { data: 2, lvl: 1, cnt: 1, timer: 100 },
      ],
    });
    const { village: now, finished } = advanceVillage(bundle, start, 1_000, 1_200);

    expect(now.timestamp).toBe(1_200);
    // The pet has 100s to go; the cannon finished at 1,100 and joined nothing (it's level 2).
    expect(now.pets).toEqual([{ data: 30, lvl: 1, timer: 100 }]);
    expect(now.buildings).toContainEqual({ data: 2, lvl: 2, cnt: 1 });
    expect(finished).toEqual([
      { key: "cannon", name: "Cannon", level: 2, count: 1, finishedAt: 1_100 },
    ]);
  });

  it("changes nothing when no time has passed", () => {
    const start = village();
    const { village: now, finished } = advanceVillage(bundle, start, 1_000, 1_000);
    expect(now.pets).toEqual(start.pets);
    expect(finished).toEqual([]);
  });
});

describe("startUpgrade", () => {
  it("puts one copy on a timer and leaves the rest", () => {
    const next = startUpgrade(bundle, village(), { key: "cannon", fromLevel: 1 });
    expect(next.buildings).toEqual([
      { data: 1, lvl: 1, cnt: 1 },
      { data: 2, lvl: 1, cnt: 2 },
      { data: 2, lvl: 1, cnt: 1, timer: 1_000 },
      { data: 3, lvl: 1, cnt: 50 },
    ]);
    expect(upgradesUnderway(bundle, next).map((u) => [u.item.key, u.pool])).toEqual([
      ["lassi", "petHouse"],
      ["cannon", "builder"],
    ]);
  });

  it("takes Gold Pass boosts off the time", () => {
    const next = startUpgrade(bundle, village(), {
      key: "archer",
      fromLevel: 1,
      timeReduction: { lab: 0.2 },
    });
    expect(next.units).toEqual([{ data: 10, lvl: 1, cnt: 1, timer: 2_880 }]);
  });

  it("does upgrades with no time at once, several at a time, merging copies", () => {
    let next = startUpgrade(bundle, village(), { key: "wall", fromLevel: 1, count: 20 });
    next = startUpgrade(bundle, next, { key: "wall", fromLevel: 1, count: 5 });
    expect(next.buildings.filter((b) => b.data === 3)).toEqual([
      { data: 3, lvl: 1, cnt: 25 },
      { data: 3, lvl: 2, cnt: 25 },
    ]);
  });

  it("builds a new copy from level 0", () => {
    const next = startUpgrade(bundle, village(), { key: "cannon", fromLevel: 0 });
    expect(next.buildings).toContainEqual({ data: 2, lvl: 0, cnt: 1, timer: 60 });
  });

  it("refuses what isn't there", () => {
    expect(() => startUpgrade(bundle, village(), { key: "cannon", fromLevel: 2 })).toThrow(
      TrackerError,
    );
    expect(() => startUpgrade(bundle, village(), { key: "archer", fromLevel: 2 })).toThrow(
      /no level 3/,
    );
    expect(() =>
      startUpgrade(bundle, village(), { key: "cannon", fromLevel: 1, count: 2 }),
    ).toThrow(/at once/);
  });
});

describe("finishUpgrade", () => {
  it("finishes an upgrade underway and merges it with its peers", () => {
    const started = startUpgrade(bundle, village(), { key: "cannon", fromLevel: 1 });
    const upgraded = startUpgrade(bundle, started, { key: "cannon", fromLevel: 1 });
    const done = finishUpgrade(
      bundle,
      finishUpgrade(bundle, upgraded, { key: "cannon", fromLevel: 1 }),
      {
        key: "cannon",
        fromLevel: 1,
      },
    );
    expect(done.buildings.filter((b) => b.data === 2)).toEqual([
      { data: 2, lvl: 1, cnt: 1 },
      { data: 2, lvl: 2, cnt: 2 },
    ]);
  });

  it("refuses when nothing is underway", () => {
    expect(() => finishUpgrade(bundle, village(), { key: "cannon", fromLevel: 1 })).toThrow(
      /underway/,
    );
  });
});

describe("availableUpgrades", () => {
  it("lists idle copies the Town Hall allows, not upgrades underway or past the Town Hall", () => {
    const start = village({
      buildings: [
        { data: 1, lvl: 2, cnt: 1 },
        { data: 2, lvl: 1, cnt: 2 },
        { data: 2, lvl: 1, cnt: 1, timer: 50 },
        { data: 3, lvl: 1, cnt: 50 },
      ],
    });
    const rows = availableUpgrades(bundle, start).map((u) => [u.item.key, u.fromLevel, u.count]);
    expect(rows).toEqual([
      ["cannon", 1, 2],
      ["wall", 1, 50],
      ["archer", 1, 1],
    ]);
  });

  it("waits for the building level an upgrade needs", () => {
    const needsLab: GameDataBundle = {
      ...bundle,
      items: bundle.items.map((i) =>
        i.key === "archer"
          ? { ...i, levels: [lvl(1), { ...lvl(2, 3_600), requires: { id: 2, level: 2 } }] }
          : i,
      ),
    };
    const keys = (v: VillageExport) => availableUpgrades(needsLab, v).map((u) => u.item.key);
    expect(keys(village())).not.toContain("archer");
    expect(
      keys(
        village({
          buildings: [
            { data: 1, lvl: 1 },
            { data: 2, lvl: 2 },
          ],
        }),
      ),
    ).toContain("archer");
  });
});

describe("workerStatus", () => {
  const withHuts: GameDataBundle = {
    ...bundle,
    items: [
      ...bundle.items,
      item({
        id: 40,
        key: "builders-hut",
        name: "Builder's Hut",
        kind: "building",
        levels: [lvl(1)],
      }),
      item({ id: 41, key: "bobs-hut", name: "B.O.B's Hut", kind: "building", levels: [lvl(1)] }),
    ],
  };

  it("counts busy builders and the research left", () => {
    const status = workerStatus(
      withHuts,
      village({
        buildings: [
          { data: 1, lvl: 1, cnt: 1 },
          { data: 2, lvl: 1, cnt: 2, timer: 500 },
          { data: 2, lvl: 2, cnt: 1, timer: 200 },
          { data: 40, lvl: 1, cnt: 5 },
          { data: 41, lvl: 1 },
        ],
        units: [{ data: 10, lvl: 1, timer: 900 }],
      }),
    );
    expect(status).toEqual({ builders: 6, busy: 3, nextBuilderSeconds: 200, labSeconds: 900 });
  });

  it("says when everyone is idle", () => {
    expect(workerStatus(withHuts, village({ pets: [] }))).toEqual({
      builders: 1,
      busy: 0,
      nextBuilderSeconds: null,
      labSeconds: null,
    });
  });
});

describe("the Builder Base", () => {
  const real = realBundle as GameDataBundle;
  const id = (key: string) => real.items.find((i) => i.key === key)?.id ?? 0;
  const builderBase = (changes: Partial<VillageExport> = {}) =>
    village({
      buildings: [{ data: id("town-hall"), lvl: 12 }],
      units: [],
      pets: [],
      buildings2: [
        { data: id("builder-hall-bb"), lvl: 6 },
        { data: id("ottos-outpost-bb"), lvl: 1 },
        { data: id("cannon-bb"), lvl: 3, cnt: 2 },
        { data: id("star-laboratory-bb"), lvl: 5 },
      ],
      units2: [{ data: id("raged-barbarian-bb"), lvl: 4, timer: 600 }],
      ...changes,
    });

  it("lists the Builder Base's upgrades and workers apart from the home village's", () => {
    const v = builderBase();
    const available = availableUpgrades(real, v, "builderBase");
    expect(available.length).toBeGreaterThan(0);
    expect(available.every((u) => u.item.village === "builderBase")).toBe(true);
    expect(available.some((u) => u.item.key === "cannon-bb" && u.fromLevel === 3)).toBe(true);
    expect(availableUpgrades(real, v).every((u) => u.item.village === "home")).toBe(true);
    expect(upgradesUnderway(real, v, "builderBase").map((u) => [u.item.key, u.pool])).toEqual([
      ["raged-barbarian-bb", "lab"],
    ]);
    expect(upgradesUnderway(real, v)).toEqual([]);
    expect(workerStatus(real, v, "builderBase")).toEqual({
      builders: 2,
      busy: 0,
      nextBuilderSeconds: null,
      labSeconds: 600,
    });
  });

  it("starts, finishes and runs down Builder Base upgrades in its own lists", () => {
    const started = startUpgrade(real, builderBase(), { key: "cannon-bb", fromLevel: 3 });
    expect(started.buildings).toEqual(builderBase().buildings);
    const timer = started.buildings2.find((e) => e.data === id("cannon-bb") && e.timer)?.timer;
    expect(timer).toBeGreaterThan(0);
    const built = startUpgrade(real, builderBase(), { key: "mine-bb", fromLevel: 0 });
    expect(built.traps2.some((e) => e.data === id("mine-bb"))).toBe(true);
    expect(built.traps).toEqual([]);

    const finished = finishUpgrade(real, started, { key: "cannon-bb", fromLevel: 3 });
    expect(finished.buildings2).toContainEqual({ data: id("cannon-bb"), lvl: 4, cnt: 1 });

    const { village: later, finished: done } = advanceVillage(real, builderBase(), 1_000, 2_000);
    expect(later.units2).toEqual([{ data: id("raged-barbarian-bb"), lvl: 5 }]);
    expect(done.map((f) => f.key)).toEqual(["raged-barbarian-bb"]);
  });
});

describe("the Clock Tower's cooldown", () => {
  it("runs down with the other timers", () => {
    const start = village({ boosts: { clocktower_cooldown: 500 } });
    expect(advanceVillage(bundle, start, 1_000, 1_200).village.boosts).toEqual({
      clocktower_cooldown: 300,
    });
    expect(advanceVillage(bundle, start, 1_000, 9_000).village.boosts).toEqual({
      clocktower_cooldown: 0,
    });
  });
});

describe("supercharges", () => {
  const real = realBundle as GameDataBundle;
  const id = (key: string) => real.items.find((i) => i.key === key)?.id ?? 0;
  // At Town Hall 17, level 4 is the Monolith's top level, and it has two supercharges.
  const charged = (monolith: Partial<VillageExport["buildings"][number]>) =>
    village({
      buildings: [
        { data: id("town-hall"), lvl: 17 },
        { data: id("monolith"), lvl: 4, ...monolith },
      ],
      units: [],
      pets: [],
    });
  const monolith = (v: VillageExport) => v.buildings.filter((e) => e.data === id("monolith"));

  it("offers the next supercharge for a building at its top level", () => {
    const offers = availableUpgrades(real, charged({ supercharge: 1 })).filter(
      (u) => u.item.key === "monolith",
    );
    expect(offers).toHaveLength(1);
    expect(offers[0]).toMatchObject({ fromLevel: 4, supercharge: 2, count: 1 });
    expect(offers[0]?.next.durationSeconds).toBe(604_800);
    // Both done: nothing left.
    const done = availableUpgrades(real, charged({ supercharge: 2 }));
    expect(done.some((u) => u.item.key === "monolith")).toBe(false);
    // Below its top level, only the level is on offer.
    const low = availableUpgrades(real, charged({ lvl: 3 })).filter(
      (u) => u.item.key === "monolith",
    );
    expect(low.map((u) => [u.fromLevel, u.supercharge])).toEqual([[3, undefined]]);
  });

  it("starts, finishes and runs down a supercharge without changing the level", () => {
    const started = startUpgrade(real, charged({}), {
      key: "monolith",
      fromLevel: 4,
      supercharge: 1,
    });
    expect(monolith(started)).toEqual([{ data: id("monolith"), lvl: 4, cnt: 1, timer: 432_000 }]);
    expect(upgradesUnderway(real, started)).toMatchObject([
      { fromLevel: 4, supercharge: 1, secondsLeft: 432_000, pool: "builder" },
    ]);
    expect(() =>
      startUpgrade(real, charged({}), { key: "monolith", fromLevel: 4, supercharge: 2 }),
    ).toThrow(TrackerError);

    const finished = finishUpgrade(real, started, {
      key: "monolith",
      fromLevel: 4,
      supercharge: 1,
    });
    expect(monolith(finished)).toEqual([{ data: id("monolith"), lvl: 4, cnt: 1, supercharge: 1 }]);
    expect(() => finishUpgrade(real, started, { key: "monolith", fromLevel: 4 })).toThrow(
      TrackerError,
    );

    const { village: later, finished: done } = advanceVillage(real, started, 1_000, 500_000);
    expect(monolith(later)).toEqual([{ data: id("monolith"), lvl: 4, cnt: 1, supercharge: 1 }]);
    expect(done).toMatchObject([{ key: "monolith", level: 4, supercharge: 1 }]);
  });

  it("clears supercharges when a building gets a new level", () => {
    const th18 = charged({ supercharge: 2 });
    th18.buildings = th18.buildings.map((e) =>
      e.data === id("town-hall") ? { ...e, lvl: 18 } : e,
    );
    const offers = availableUpgrades(real, th18).filter((u) => u.item.key === "monolith");
    expect(offers.map((u) => [u.fromLevel, u.supercharge])).toEqual([[4, undefined]]);
    const started = startUpgrade(real, th18, { key: "monolith", fromLevel: 4 });
    expect(monolith(started)[0]?.supercharge).toBeUndefined();
    const { village: later } = advanceVillage(real, started, 1_000, 10_000_000);
    expect(monolith(later)).toEqual([{ data: id("monolith"), lvl: 5, cnt: 1 }]);
  });
});

describe("a supercharge running while the Town Hall goes up", () => {
  const real = realBundle as GameDataBundle;
  const id = (key: string) => real.items.find((i) => i.key === key)?.id as number;
  const DAY = 86_400;
  const village = VillageExport.parse({
    buildings: [
      { data: id("town-hall"), lvl: 18, timer: DAY },
      { data: id("x-bow"), lvl: 13, timer: 5 * DAY },
    ],
  });
  const xbow = (v: VillageExport) => v.buildings.find((e) => e.data === id("x-bow"));

  it("is still a supercharge, however often the village is saved", () => {
    const between = advanceVillage(real, village, 0, 2 * DAY).village;
    expect(upgradesUnderway(real, between)).toMatchObject([{ fromLevel: 13, supercharge: 1 }]);
    const after = advanceVillage(real, between, 2 * DAY, 6 * DAY).village;
    expect(xbow(after)).toEqual({ data: id("x-bow"), lvl: 13, supercharge: 1 });
    expect(after).toEqual(advanceVillage(real, village, 0, 6 * DAY).village);
  });

  it("is still one when the Town Hall is finished by hand", () => {
    const done = finishUpgrade(real, village, { key: "town-hall", fromLevel: 18 });
    const charged = finishUpgrade(real, done, { key: "x-bow", fromLevel: 13, supercharge: 1 });
    expect(xbow(charged)).toEqual({ data: id("x-bow"), lvl: 13, supercharge: 1 });
  });
});
