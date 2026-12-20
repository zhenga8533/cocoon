import type { GameDataBundle } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { maxLevelAt, profileRush } from "../src/planner";

const bundle = realBundle as GameDataBundle;

/** Every hero, troop, spell and pet maxed for Town Hall `hall`. */
const maxedFor = (hall: number) =>
  bundle.items
    .filter(
      (item) =>
        item.village === "home" &&
        ["hero", "troop", "spell", "pet"].includes(item.kind) &&
        maxLevelAt(item, hall) > 0,
    )
    .map((item) => ({ name: item.name, level: maxLevelAt(item, hall), village: "home" }));

describe("profileRush", () => {
  it("calls a profile maxed for the Town Hall below not rushed", () => {
    const rush = profileRush(bundle, { townHallLevel: 10, units: maxedFor(9) });
    expect(rush).toMatchObject({ townHallLevel: 9, rushed: 0, items: [] });
    expect(rush?.categories.heroes.total).toBeGreaterThan(0);
    expect(rush?.categories.buildings.total).toBe(0);
  });

  it("counts low and missing units, and ignores the builder base", () => {
    const units = maxedFor(9)
      .filter((u) => u.name !== "Archer Queen")
      .map((u) => (u.name === "Barbarian King" ? { ...u, level: 1 } : u));
    units.push({ name: "Battle Machine", level: 1, village: "builderBase" });
    const rush = profileRush(bundle, { townHallLevel: 10, units });
    expect(rush?.rushed).toBeGreaterThan(0.05);
    expect(rush?.categories.research).toEqual({
      done: rush?.categories.research.total,
      total: rush?.categories.research.total,
    });
    expect(
      rush?.items.map((i) => [i.item.name, i.lowestLevel, i.maxLevel === maxLevelAt(i.item, 9)]),
    ).toEqual([
      ["Barbarian King", 1, true],
      ["Archer Queen", 0, true],
    ]);
  });

  it("has nothing to measure at Town Hall 1", () => {
    expect(profileRush(bundle, { townHallLevel: 1, units: [] })).toBeNull();
  });
});
