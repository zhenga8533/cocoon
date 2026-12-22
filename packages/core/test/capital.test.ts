import type { ClanCapital } from "@cocoon/game-data";
import { describe, expect, it } from "vitest";
import { capitalProgress, capitalUnitLevel } from "../src/index";

const capital: ClanCapital = {
  districts: [
    {
      id: 70000000,
      key: "capital-peak",
      name: "Capital Peak",
      hall: "capitalHall",
      maxHallLevel: 10,
    },
    {
      id: 70000001,
      key: "barbarian-camp",
      name: "Barbarian Camp",
      hall: "districtHall",
      maxHallLevel: 5,
      unlockedAt: 2,
    },
    {
      id: 70000002,
      key: "wizard-valley",
      name: "Wizard Valley",
      hall: "districtHall",
      maxHallLevel: 5,
      unlockedAt: 3,
    },
  ],
  units: [
    {
      key: "capital-battle-ram",
      name: "Battle Ram",
      kind: "troop",
      building: "Battle Ram Barracks",
      districtId: 70000001,
      hallLevels: [1, 2, 3, 4, 5],
    },
    {
      key: "capital-minion-horde",
      name: "Minion Horde",
      kind: "troop",
      building: "Minion Barracks",
      districtId: 70000001,
      hallLevels: [2, 2, 3, 4, 5],
    },
    {
      key: "capital-jump-spell",
      name: "Jump Spell",
      kind: "spell",
      building: "Jump Spell Factory",
      districtId: 70000002,
      hallLevels: [2, 2, 3, 4, 5],
    },
  ],
};

describe("capitalUnitLevel", () => {
  it("counts the levels a hall allows", () => {
    expect(capitalUnitLevel([2, 2, 3, 4, 5], 0)).toBe(0);
    expect(capitalUnitLevel([2, 2, 3, 4, 5], 1)).toBe(0);
    expect(capitalUnitLevel([2, 2, 3, 4, 5], 2)).toBe(2);
    expect(capitalUnitLevel([2, 2, 3, 4, 5], 5)).toBe(5);
  });
});

describe("capitalProgress", () => {
  it("puts each troop and spell at the level its district's hall allows", () => {
    const progress = capitalProgress(capital, [
      { id: 70000000, districtHallLevel: 4 },
      { id: 70000001, districtHallLevel: 3 },
    ]);
    expect(progress.districts.map((d) => [d.district.name, d.hallLevel])).toEqual([
      ["Capital Peak", 4],
      ["Barbarian Camp", 3],
      // Not in the clan's list: still locked.
      ["Wizard Valley", 0],
    ]);
    expect(progress.hallsDone).toBe(7);
    expect(progress.hallsTotal).toBe(20);
    const [troops, spells] = progress.groups;
    expect(troops?.units).toEqual([
      { name: "Battle Ram", artKey: "capital-battle-ram", level: 3, maxLevel: 5 },
      { name: "Minion Horde", artKey: "capital-minion-horde", level: 3, maxLevel: 5 },
    ]);
    expect(troops).toMatchObject({ title: "Troops", done: 6, total: 10 });
    expect(spells).toMatchObject({ title: "Spells", done: 0, total: 5 });
  });

  it("caps a hall level the game data doesn't know yet", () => {
    const progress = capitalProgress(capital, [{ id: 70000001, districtHallLevel: 6 }]);
    expect(progress.districts[1]?.hallLevel).toBe(5);
    expect(progress.groups[0]?.units[0]?.level).toBe(5);
  });
});
