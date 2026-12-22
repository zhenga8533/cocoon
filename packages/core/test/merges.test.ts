import type { GameDataBundle } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { generateLayout } from "../src/generate";
import { layoutPieces, stagePieces, tidyLayout } from "../src/layout";
import { planVillage } from "../src/planner";
import { createSampleVillage } from "../src/sampleVillage";
import { availableUpgrades, startUpgrade, TrackerError } from "../src/tracker";
import { VillageExport } from "../src/villageExport";
import { copiesAllowed, mergedAtMax, mergeUsesOf } from "../src/villages";

const real = realBundle as GameDataBundle;
const item = (key: string) => {
  const found = real.items.find((i) => i.key === key);
  if (!found) throw new Error(`no ${key}`);
  return found;
};
const id = (key: string) => item(key).id;

/** A Town Hall 18 village that has merged everything it can, like a real maxed export. */
const merged = () =>
  VillageExport.parse({
    buildings: [
      { data: id("town-hall"), lvl: 18 },
      { data: id("archer-tower"), lvl: 21, cnt: 2 },
      { data: id("multi-archer-tower"), lvl: 4, cnt: 3 },
      { data: id("ricochet-cannon"), lvl: 4, cnt: 3 },
      { data: id("multi-gear-tower"), lvl: 3 },
      { data: id("wizard-tower"), lvl: 17, cnt: 2 },
      { data: id("super-wizard-tower"), lvl: 2, cnt: 2 },
    ],
  });

const merged17 = () => VillageExport.parse({ buildings: [{ data: id("town-hall"), lvl: 17 }] });

describe("merged buildings", () => {
  it("know what they're merged from", () => {
    expect(mergeUsesOf(real, id("archer-tower")).map((u) => [u.into.key, u.count])).toEqual(
      expect.arrayContaining([
        ["multi-archer-tower", 2],
        ["multi-gear-tower", 1],
      ]),
    );
    // The Town Hall takes the Eagle Artillery from the level that merges it.
    const eagle = item("eagle-artillery");
    expect(copiesAllowed(real, eagle, 16, () => 0)).toBe(1);
    expect(copiesAllowed(real, eagle, 17, () => 0)).toBe(0);
  });

  it("leave fewer of what they're made from", () => {
    const village = merged();
    const owned = (into: { id: number }) =>
      village.buildings.filter((e) => e.data === into.id).reduce((n, e) => n + (e.cnt ?? 1), 0);
    expect(copiesAllowed(real, item("archer-tower"), 18, owned)).toBe(2);
    expect(copiesAllowed(real, item("cannon"), 18, owned)).toBe(0);
    expect(copiesAllowed(real, item("wizard-tower"), 18, owned)).toBe(2);
    // Before merging, every copy the hall allows is still there.
    expect(copiesAllowed(real, item("archer-tower"), 18, () => 0)).toBe(9);
  });

  it("don't leave a merged village with copies to build", () => {
    const plan = planVillage(real, merged());
    const unbuilt = plan.items.filter((i) => i.copies.some((c) => c.level === 0));
    for (const key of ["archer-tower", "cannon", "wizard-tower", "eagle-artillery"]) {
      expect(unbuilt.some((i) => i.item.key === key)).toBe(false);
    }
    expect(
      availableUpgrades(real, merged())
        .filter((u) => u.fromLevel === 0)
        .map((u) => u.item.key),
    ).not.toContain("cannon");
  });

  it("wait for the buildings they take to reach the level they need", () => {
    const village = VillageExport.parse({
      buildings: [
        { data: id("town-hall"), lvl: 16 },
        { data: id("archer-tower"), lvl: 20, cnt: 8 },
      ],
    });
    const plan = planVillage(real, village);
    const tasks = Object.values(plan.schedule.pools).flatMap((p) =>
      p.workers.flatMap((w) => w.upgrades),
    );
    const builds = tasks.filter((t) => t.key === "multi-archer-tower" && t.level === 1);
    expect(builds).toHaveLength(2);
    const firstTower = Math.min(
      ...tasks.filter((t) => t.key === "archer-tower" && t.level === 21).map((t) => t.endSeconds),
    );
    for (const build of builds) expect(build.startSeconds).toBeGreaterThanOrEqual(firstTower);
  });

  it("each wait for their own buildings, not one that's ready already", () => {
    const village = VillageExport.parse({
      buildings: [
        { data: id("town-hall"), lvl: 16 },
        { data: id("archer-tower"), lvl: 21 },
        { data: id("archer-tower"), lvl: 20, cnt: 7 },
      ],
    });
    const plan = planVillage(real, village, { builders: 8 });
    const tasks = plan.schedule.pools.builder.workers.flatMap((w) => w.upgrades);
    const builds = tasks
      .filter((t) => t.key === "multi-archer-tower" && t.level === 1)
      .map((t) => t.startSeconds)
      .sort((a, b) => a - b);
    const ready = tasks
      .filter((t) => t.key === "archer-tower" && t.level === 21)
      .map((t) => t.endSeconds)
      .sort((a, b) => a - b);
    // The first takes the ready tower and one more; the second takes two others.
    expect(builds[0]).toBeGreaterThanOrEqual(ready[0] as number);
    expect(builds[1]).toBeGreaterThanOrEqual(ready[2] as number);
  });

  it("can be planned up to the last hall from any village", () => {
    for (let hall = 14; hall <= 18; hall++) {
      for (const strategy of ["max", "rush"] as const) {
        const plan = planVillage(real, createSampleVillage(real, hall), {
          targetTownHall: 19,
          strategy,
        });
        expect(plan.townHalls.every((t) => t.endSeconds !== undefined)).toBe(true);
      }
    }
  });

  it("leave nothing to supercharge of what they take", () => {
    const village = VillageExport.parse({
      buildings: [
        { data: id("town-hall"), lvl: 18 },
        { data: id("archer-tower"), lvl: 21, cnt: 2 },
        { data: id("scattershot"), lvl: 7, cnt: 2 },
      ],
    });
    const supers = (targetTownHall: number) =>
      planVillage(real, village, { targetTownHall })
        .schedule.pools.builder.workers.flatMap((w) => w.upgrades)
        .filter((t) => t.key === "scattershot" && t.supercharge);
    expect(supers(18).length).toBeGreaterThan(0);
    expect(supers(19)).toEqual([]);
  });

  it("don't make a village look rushed for what its hall merged", () => {
    const rush = planVillage(real, merged17()).rush;
    expect(rush?.items.map((i) => i.item.key)).not.toContain("eagle-artillery");
  });

  it("are only offered with copies ready, and take them when started", () => {
    const village = (level: number) =>
      VillageExport.parse({
        buildings: [
          { data: id("town-hall"), lvl: 16 },
          { data: id("archer-tower"), lvl: level, cnt: 8 },
        ],
      });
    const offer = (v: VillageExport) =>
      availableUpgrades(real, v).find((u) => u.item.key === "multi-archer-tower");
    expect(offer(village(20))).toBeUndefined();
    expect(offer(village(21))).toMatchObject({ fromLevel: 0, count: 2 });

    const started = startUpgrade(real, village(21), { key: "multi-archer-tower", fromLevel: 0 });
    const towers = started.buildings.filter((e) => e.data === id("archer-tower"));
    expect(towers).toEqual([{ data: id("archer-tower"), lvl: 21, cnt: 6 }]);
    expect(started.buildings.some((e) => e.data === id("multi-archer-tower"))).toBe(true);
    expect(() =>
      startUpgrade(real, village(20), { key: "multi-archer-tower", fromLevel: 0 }),
    ).toThrow(TrackerError);
  });

  it("let the Town Hall take the Eagle Artillery", () => {
    const village = VillageExport.parse({
      buildings: [
        { data: id("town-hall"), lvl: 16 },
        { data: id("eagle-artillery"), lvl: 7 },
      ],
    });
    const started = startUpgrade(real, village, { key: "town-hall", fromLevel: 16 });
    expect(started.buildings.some((e) => e.data === id("eagle-artillery"))).toBe(false);
  });

  it("share their slots in layouts", () => {
    const cannon = (pieces: ReturnType<typeof layoutPieces>) =>
      pieces.find((p) => p.item.key === "cannon")?.allowed ?? 0;
    expect(cannon(layoutPieces(real, 18))).toBe(7);
    expect(cannon(layoutPieces(real, 18, "home", mergedAtMax(18)))).toBe(0);
    // A layout with three Ricochet Cannons has room for one Cannon.
    const layout = {
      townHall: 18,
      placements: [
        { id: id("ricochet-cannon"), x: 0, y: 0 },
        { id: id("ricochet-cannon"), x: 4, y: 0 },
        { id: id("ricochet-cannon"), x: 8, y: 0 },
        { id: id("cannon"), x: 0, y: 10 },
        { id: id("cannon"), x: 4, y: 10 },
      ],
    };
    expect(tidyLayout(real, layout).placements.filter((p) => p.id === id("cannon"))).toHaveLength(
      1,
    );
    expect(cannon(stagePieces(real, layout, 1).pieces)).toBe(1);
    // Generated bases and samples are finished: merged, with none of what they took.
    const generated = generateLayout(real, 18);
    expect(generated.placements.some((p) => p.id === id("cannon"))).toBe(false);
    const sample = createSampleVillage(real, 18);
    expect(sample.buildings.some((e) => e.data === id("cannon"))).toBe(false);
    expect(sample.buildings.some((e) => e.data === id("eagle-artillery"))).toBe(false);
  });
});
