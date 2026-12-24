import type { GameDataBundle } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import {
  type ArmyGroup,
  armyCapacity,
  armyHousing,
  armyLink,
  armyUnits,
  formatArmyCode,
  housingAt,
  parseArmyCode,
  seasonalItems,
  superTroopItems,
  superTroopKinds,
} from "../src/army";
import { maxLevelAt } from "../src/planner";

const bundle = realBundle as GameDataBundle;
const byKey = (key: string) => {
  const item = bundle.items.find((i) => i.key === key);
  if (!item) throw new Error(`no ${key}`);
  return item;
};

describe("armyCapacity", () => {
  it("adds up maxed army buildings for a Town Hall", () => {
    // Four Army Camps of 85, a Spell Factory of 10 and a Dark Spell Factory of 1, a Workshop of 3.
    expect(armyCapacity(bundle, 17)).toEqual({
      army: { troops: 340, spells: 11, siegeMachines: 3 },
      clanCastle: { troops: 55, spells: 3, siegeMachines: 2 },
    });
    expect(armyCapacity(bundle, 9).army).toEqual({ troops: 220, spells: 9, siegeMachines: 0 });
  });

  it("gives a first Town Hall one camp and no Clan Castle", () => {
    expect(armyCapacity(bundle, 1)).toEqual({
      army: { troops: 20, spells: 0, siegeMachines: 0 },
      clanCastle: { troops: 0, spells: 0, siegeMachines: 0 },
    });
  });
});

describe("armyUnits", () => {
  const groups = armyUnits(bundle);
  const keys = (group: ArmyGroup) => groups.get(group)?.map((i) => i.key) ?? [];

  it("sorts troops and spells by the building that trains them", () => {
    expect(keys("elixirTroops")).toContain("barbarian");
    expect(keys("darkTroops")).toContain("minion");
    expect(keys("siegeMachines")).toContain("wall-wrecker");
    expect(keys("elixirSpells")).toContain("lightning-spell");
    expect(keys("darkSpells")).toContain("earthquake-spell");
  });

  it("lists squads on their own, none of them donatable", () => {
    const squads = groups.get("squads") ?? [];
    expect(squads).toHaveLength(12);
    expect(squads.every((i) => i.donatable === false)).toBe(true);
    expect(squads.filter((i) => maxLevelAt(i, 9) > 0).map((i) => i.name)).toEqual([
      "Barch Squad",
      "Giant Wizard Squad",
    ]);
    // Everything else trained can be donated.
    expect(byKey("barbarian").donatable).toBeUndefined();
  });

  it("takes a squad's housing from the level a Town Hall reaches", () => {
    expect(housingAt(byKey("pekka-titan-squad"), 18)).toBe(46);
    expect(housingAt(byKey("pekka-titan-squad"), 19)).toBe(44);
    expect(housingAt(byKey("barch-squad"), 19)).toBe(15);
  });

  it("leaves out builder base troops", () => {
    const all = [...groups.values()].flat();
    expect(all.some((i) => i.village !== "home")).toBe(false);
  });
});

describe("super troops", () => {
  const supers = superTroopItems(bundle);
  const superItem = (key: string) => {
    const item = supers.find((i) => i.key === key);
    if (!item) throw new Error(`no ${key}`);
    return item;
  };

  it("lists every super troop with its housing, in its own group", () => {
    expect(supers).toHaveLength(bundle.superTroopBoosts?.troops.length ?? -1);
    expect(armyUnits(bundle).get("superTroops")).toEqual(supers);
    expect(superItem("super-barbarian")).toMatchObject({
      id: 4_000_026,
      name: "Super Barbarian",
      kind: "troop",
      housingSpace: 5,
    });
    expect(supers.slice(0, 3).map((i) => i.name)).toEqual([
      "Super Barbarian",
      "Super Archer",
      "Super Wall Breaker",
    ]);
  });

  it("has its original's levels, from the one needed to boost it", () => {
    const barbarian = byKey("barbarian");
    const levels = superItem("super-barbarian").levels;
    // Boosting needs a level 7 Barbarian.
    expect(levels[0]?.level).toBe(7);
    expect(levels.at(-1)?.level).toBe(barbarian.levels.at(-1)?.level);
    expect(levels.every((level) => level.cost.length === 0)).toBe(true);
  });

  it("unlocks once the Town Hall can boost and the original is high enough", () => {
    const minHall = bundle.superTroopBoosts?.minHallLevel ?? 0;
    const barbarians = superItem("super-barbarian");
    expect(maxLevelAt(barbarians, minHall - 1)).toBe(0);
    expect(maxLevelAt(barbarians, minHall)).toBe(maxLevelAt(byKey("barbarian"), minHall));
    // A Yeti needs level 2, which only a Town Hall above the minimum reaches.
    const yetiHall = byKey("yeti").levels.find((l) => l.level === 2)?.hallLevel ?? 0;
    expect(yetiHall).toBeGreaterThan(minHall);
    expect(maxLevelAt(superItem("super-yeti"), yetiHall - 1)).toBe(0);
    expect(maxLevelAt(superItem("super-yeti"), yetiHall)).toBe(2);
  });

  it("counts the kinds of super troop in an army", () => {
    const units = new Map([
      [1, { group: "superTroops" as const }],
      [2, { group: "superTroops" as const }],
      [3, { group: "elixirTroops" as const }],
    ]);
    expect(
      superTroopKinds(
        [
          { id: 3, count: 10 },
          { id: 2, count: 4 },
          { id: 1, count: 0 },
          { id: 99, count: 1 },
        ],
        units,
      ),
    ).toEqual([2]);
  });

  it("is empty for a bundle without super troops", () => {
    expect(superTroopItems({ ...bundle, superTroopBoosts: undefined } as GameDataBundle)).toEqual(
      [],
    );
  });
});

describe("seasonal troops", () => {
  const groups = armyUnits(bundle);
  const byName = (name: string) => seasonalItems(bundle).find((item) => item.name === name);

  it("puts event troops and spells in groups of their own", () => {
    const troops = groups.get("seasonalTroops") ?? [];
    const spells = groups.get("seasonalSpells") ?? [];
    expect(troops.map((t) => t.name)).toContain("Ice Wizard");
    expect(spells.map((s) => s.name)).toContain("Santa's Surprise");
    expect(troops.every((t) => t.kind === "troop" && t.housingSpace)).toBe(true);
    expect(spells.every((s) => s.kind === "spell" && s.housingSpace)).toBe(true);
    // They aren't regular troops too.
    const regular = (groups.get("elixirTroops") ?? []).map((t) => t.name);
    expect(regular).not.toContain("Ice Wizard");
  });

  it("gets the level a Town Hall reaches, from the one that can use it", () => {
    const yeti = byName("Frost Yeti");
    expect(yeti).toBeDefined();
    if (!yeti) return;
    expect(maxLevelAt(yeti, 5)).toBe(0);
    // Unlocked at Town Hall 6 with the six levels up to it.
    expect(maxLevelAt(yeti, 6)).toBe(6);
    expect(maxLevelAt(yeti, 12)).toBe(12);
    expect(yeti.levels.every((level) => level.cost.length === 0)).toBe(true);
  });

  it("counts seasonal spells against spell room", () => {
    const units = new Map([
      [1, { group: "seasonalTroops" as const, housingSpace: 4 }],
      [2, { group: "seasonalSpells" as const, housingSpace: 2 }],
    ]);
    expect(
      armyHousing(
        [
          { id: 1, count: 3 },
          { id: 2, count: 2 },
        ],
        units,
      ),
    ).toEqual({ troops: 12, spells: 4, siegeMachines: 0 });
  });

  it("is empty for a bundle without them", () => {
    expect(seasonalItems({ ...bundle, seasonalTroops: undefined } as GameDataBundle)).toEqual([]);
  });
});

describe("armyHousing", () => {
  const units = new Map([
    [1, { group: "elixirTroops" as const, housingSpace: 5 }],
    [2, { group: "siegeMachines" as const, housingSpace: 1 }],
    [3, { group: "darkSpells" as const, housingSpace: 1 }],
    [4, { group: "elixirSpells" as const, housingSpace: 2 }],
  ]);

  it("counts troops and spells by housing, siege machines one each", () => {
    expect(
      armyHousing(
        [
          { id: 1, count: 10 },
          { id: 2, count: 2 },
          { id: 3, count: 3 },
          { id: 4, count: 2 },
          { id: 99, count: 5 },
        ],
        units,
      ),
    ).toEqual({ troops: 50, spells: 7, siegeMachines: 2 });
  });
});

describe("army codes", () => {
  const barbarian = byKey("barbarian").id;
  const archer = byKey("archer").id;
  const lightning = byKey("lightning-spell").id;

  it("writes troops then spells, by row", () => {
    expect(
      formatArmyCode([
        { id: barbarian, count: 10 },
        { id: lightning, count: 2 },
        { id: archer, count: 5 },
      ]),
    ).toBe("u10x0-5x1s2x0");
    expect(formatArmyCode([{ id: lightning, count: 0 }])).toBe("");
  });

  it("reads a code back, adding up repeats", () => {
    expect(parseArmyCode("u10x0-5x1-2x0s2x0")).toEqual([
      { id: barbarian, count: 12 },
      { id: archer, count: 5 },
      { id: lightning, count: 2 },
    ]);
    expect(parseArmyCode("s3x0")).toEqual([{ id: lightning, count: 3 }]);
    expect(parseArmyCode("")).toEqual([]);
  });

  it("rejects anything else", () => {
    for (const bad of ["u10", "x", "u1x0s", "s1x0u1x0", "u1x0--2x1", "u1234x0"]) {
      expect(parseArmyCode(bad), bad).toBeNull();
    }
  });

  it("links to the game's army copy action", () => {
    expect(armyLink([{ id: barbarian, count: 1 }])).toBe(
      "https://link.clashofclans.com/en?action=CopyArmy&army=u1x0",
    );
  });
});
