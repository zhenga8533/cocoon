import type { GameDataBundle } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { type ProfileInput, profileProgress } from "../src/profile";

const bundle = realBundle as GameDataBundle;
const unit = (name: string, level: number, village = "home", maxLevel = 99) => ({
  name,
  level,
  maxLevel,
  village,
});

const profile: ProfileInput = {
  townHallLevel: 9,
  builderHallLevel: 5,
  heroes: [
    { ...unit("Barbarian King", 30), equipment: [unit("Barbarian Puppet", 10)] },
    unit("Battle Machine", 5, "builderBase"),
  ],
  heroEquipment: [unit("Barbarian Puppet", 10)],
  troops: [
    unit("Hog Rider", 4),
    unit("Barbarian", 6),
    unit("Wall Wrecker", 2),
    unit("L.A.S.S.I", 3),
    { ...unit("Super Barbarian", 6), superTroopIsActive: true },
    { ...unit("Super Archer", 6), superTroopIsActive: false },
    // Not boosted: the API leaves the flag out, so only the game data says it's a super troop.
    unit("Super Wizard", 1),
    unit("Mystery Troop", 3, "home", 5),
    unit("Raged Barbarian", 8, "builderBase"),
  ],
  spells: [unit("Rage Spell", 5)],
};

describe("profileProgress", () => {
  const [home, builderBase] = profileProgress(bundle, profile);

  it("groups troops and spells by the building that makes them", () => {
    expect(home?.groups.map((g) => g.title)).toEqual([
      "Heroes",
      "Pets",
      "Hero equipment",
      "Barracks",
      "Dark Barracks",
      "Workshop",
      "Spell Factory",
      "Other",
    ]);
    // Game order within a group, not the order the profile lists them.
    expect(home?.groups.find((g) => g.title === "Barracks")?.units[0]?.name).toBe("Barbarian");
  });

  it("measures each unit against what the Town Hall allows", () => {
    const king = home?.groups[0]?.units[0];
    const barbarians = bundle.items.find((i) => i.key === "barbarian");
    expect(king?.maxLevel).toBe(30);
    expect(king?.equipment?.map((e) => e.name)).toEqual(["Barbarian Puppet"]);
    const barbarian = home?.groups.find((g) => g.title === "Barracks")?.units[0];
    expect(barbarian?.maxLevel).toBe(
      Math.max(...(barbarians?.levels.filter((l) => l.hallLevel <= 9).map((l) => l.level) ?? [])),
    );
    // Unknown units keep the profile's own max.
    expect(home?.groups.at(-1)?.units[0]).toMatchObject({ name: "Mystery Troop", maxLevel: 5 });
  });

  it("lists boosted super troops instead of grouping them", () => {
    expect(home?.activeSuperTroops).toEqual(["Super Barbarian"]);
  });

  it("leaves equipment out of the village's total", () => {
    const counted = home?.groups.filter((g) => g.title !== "Hero equipment") ?? [];
    expect(home?.total).toBe(counted.reduce((sum, g) => sum + g.total, 0));
    expect(home?.done).toBe(counted.reduce((sum, g) => sum + g.done, 0));
  });

  it("reads the Builder Base against the Builder Hall", () => {
    expect(builderBase).toMatchObject({ village: "builderBase", hallLevel: 5 });
    expect(builderBase?.groups.map((g) => g.title)).toEqual(["Heroes", "Builder Barracks"]);
  });

  it("measures Builder Base units that start above level 1 by the game's numbers", () => {
    const [, bb] = profileProgress(bundle, {
      townHallLevel: 9,
      builderHallLevel: 8,
      heroes: [unit("Battle Copter", 15, "builderBase")],
      heroEquipment: [],
      troops: [unit("Power P.E.K.K.A", 16, "builderBase")],
      spells: [],
    });
    const units = bb?.groups.flatMap((g) => g.units) ?? [];
    // Builder Hall 8 allows the P.E.K.K.A levels 13 to 16 and the Copter 15 to 25.
    expect(units.map((u) => [u.name, u.level, u.maxLevel])).toEqual([
      ["Battle Copter", 15, 25],
      ["Power P.E.K.K.A", 16, 16],
    ]);
  });
});
