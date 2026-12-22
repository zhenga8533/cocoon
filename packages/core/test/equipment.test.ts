import type { GameDataBundle } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import {
  equipmentByHero,
  equipmentLevelsOf,
  oreToLevel,
  oreWeeks,
  unitLevelOf,
  warOrePerWeek,
} from "../src/equipment";
import { VillageExport } from "../src/villageExport";

const bundle = realBundle as GameDataBundle;
const item = (key: string) => {
  const found = bundle.items.find((i) => i.key === key);
  if (!found) throw new Error(`no ${key}`);
  return found;
};

describe("equipmentByHero", () => {
  it("lists each hero a Town Hall has with the equipment it wears", () => {
    expect(equipmentByHero(bundle, 7)).toEqual([]); // no Blacksmith yet
    const th8 = equipmentByHero(bundle, 8);
    expect(th8.map((g) => g.hero.key)).toEqual(["barbarian-king", "archer-queen"]);
    expect(th8[0]?.equipment.map((e) => e.key)).toContain("barbarian-puppet");
    const th17 = equipmentByHero(bundle, 17);
    expect(th17.map((g) => g.hero.key)).toContain("dragon-duke");
    for (const group of th17) {
      expect(group.equipment.every((e) => e.hero === group.hero.id)).toBe(true);
    }
  });
});

describe("oreToLevel", () => {
  it("adds up the ore of every level between, level 1 being the unlock", () => {
    const puppet = item("barbarian-puppet");
    expect(oreToLevel(puppet, 1, 1)).toEqual({ shinyOre: 0, glowyOre: 0, starryOre: 0 });
    expect(oreToLevel(puppet, 0, 3)).toEqual({ shinyOre: 360, glowyOre: 20, starryOre: 0 });
    expect(oreToLevel(puppet, 1, 3)).toEqual(oreToLevel(puppet, 0, 3));
    expect(oreToLevel(puppet, 3, 2)).toEqual({ shinyOre: 0, glowyOre: 0, starryOre: 0 });
    const full = oreToLevel(item("giant-gauntlet"), 1, 27);
    expect(full.starryOre).toBeGreaterThan(0);
    expect(full.shinyOre).toBeGreaterThan(full.glowyOre);
  });
});

describe("equipmentLevelsOf", () => {
  it("reads equipment levels from a village export", () => {
    const village = VillageExport.parse({
      equipment: [
        { data: item("rage-vial").id, lvl: 9 },
        { data: item("giant-gauntlet").id, lvl: 15 },
      ],
    });
    expect(equipmentLevelsOf(village)).toEqual(
      new Map([
        [item("rage-vial").id, 9],
        [item("giant-gauntlet").id, 15],
      ]),
    );
  });
});

describe("unitLevelOf", () => {
  it("reads a spell's level, and 0 for what the village hasn't", () => {
    const village = VillageExport.parse({ spells: [{ data: item("lightning-spell").id, lvl: 7 }] });
    expect(unitLevelOf(village, item("lightning-spell"))).toBe(7);
    expect(unitLevelOf(village, item("earthquake-spell"))).toBe(0);
  });
});

describe("warOrePerWeek", () => {
  it("scales the most a war pays by the result and the wars a week", () => {
    const perWar = bundle.warOre?.byHall[12];
    expect(warOrePerWeek(bundle, 13, 1, "win")).toEqual(perWar);
    expect(warOrePerWeek(bundle, 13, 2, "lose")).toEqual(perWar);
    expect(warOrePerWeek(bundle, 13, 0, "win")).toEqual({ shinyOre: 0, glowyOre: 0, starryOre: 0 });
    // Beyond the last Town Hall the data lists, the last one holds.
    expect(warOrePerWeek(bundle, 99, 1, "win")).toEqual(bundle.warOre?.byHall.at(-1));
  });
});

describe("oreWeeks", () => {
  it("rounds up, and never finishes without income", () => {
    expect(
      oreWeeks(
        { shinyOre: 1000, glowyOre: 0, starryOre: 10 },
        { shinyOre: 300, glowyOre: 5, starryOre: 0 },
      ),
    ).toEqual({
      shinyOre: 4,
      glowyOre: 0,
      starryOre: Number.POSITIVE_INFINITY,
      overall: Number.POSITIVE_INFINITY,
    });
    expect(
      oreWeeks(
        { shinyOre: 0, glowyOre: 0, starryOre: 0 },
        { shinyOre: 0, glowyOre: 0, starryOre: 0 },
      ).overall,
    ).toBe(0);
  });
});
