import { describe, expect, it } from "vitest";
import { parseSupercellCsv } from "../pipeline/csv.ts";
import { type CapitalInput, readCapital, StartingLayout } from "../pipeline/normalize.ts";

const csv = (...rows: string[]) => parseSupercellCsv(rows.join("\n"));

/** A made-up capital in the shape of the real files: two districts, two troops, a spell. */
const input = (): CapitalInput => ({
  tables: {
    buildings: csv(
      "Name,BuildingLevel,BuildingClass,TownHallLevel",
      "String,int,String,int",
      "Capital Hall,1,Town Hall,0", // 63000000
      ",2,,1",
      ",3,,2",
      "District Hall,1,Town Hall,", // 63000001
      ",2,,",
      ",3,,",
      "Ram Barracks,1,Army,1", // 63000002
      ",2,,2",
      ",3,,3",
      "Wizard Barracks,1,Army,1", // 63000003
      ",2,,2",
      "Heal Factory,1,Army,1", // 63000004
      ",2,,3",
      "Cannon,1,Defense,1", // 63000005
    ),
    characters: csv(
      "Name,TroopLevel,TID,BarrackLevel,ProductionBuilding,Deprecated,IconSWF,IconExportName",
      "String,int,String,int,String,boolean,String,String",
      "Ram,1,TID_RAM,1,Ram Barracks,,sc/ui.sc,icon_unit_battleram_cc",
      ",2,,2,,",
      ",3,,3,,",
      "Defensive Ram,1,TID_RAM,1,Ram Barracks,",
      "Wizard Squad,1,TID_WIZARDS,,Wizard Barracks,",
      ",2,,,,",
      "Old Troop,1,TID_OLD,1,Old Barracks,true",
    ),
    spells: csv(
      "Name,Level,TID,SpellForgeLevel,ProductionBuilding",
      "String,int,String,int,String",
      "Capital Heal,1,TID_HEAL,,Heal Factory",
      ",2,,,",
    ),
    districts: csv(
      "Name,TID,RequiredCapitalHallLevels,Json,GlobalID",
      "String,String,int,String,int",
      "PeakDistrict,TID_PEAK,,level/peak.json,70000000",
      "CampDistrict,TID_CAMP,2,level/camp.json,70000001",
    ),
    ruins: csv(
      "Name,RequiredHallLevel,CapitalBuilding,BuildingLevel",
      "String,int,String,int",
      "Camp_Level1_Buildings_1,1,Cannon,1", // 62000000
      "Camp_Level2_Buildings_1,2,Wizard Barracks,1", // 62000001
      ",,Heal Factory,1",
    ),
  },
  layouts: new Map([
    [
      "level/peak.json",
      StartingLayout.parse({ buildings: [{ data: 63000000 }, { data: 63000005 }] }),
    ],
    [
      "level/camp.json",
      StartingLayout.parse({
        buildings: [{ data: 63000001 }, { data: 63000002 }, { data: 63000005 }],
        compounds: [{ data: 62000000 }, { data: 62000001 }],
      }),
    ],
  ]),
});

const texts = new Map([
  ["TID_PEAK", "Capital Peak"],
  ["TID_CAMP", "Barbarian Camp"],
  ["TID_RAM", "Battle Ram"],
  ["TID_WIZARDS", "Super Wizards"],
  ["TID_HEAL", "Healing Spell"],
]);

describe("readCapital", () => {
  it("reads the districts with their halls", () => {
    const capital = readCapital(input(), texts, []);
    expect(capital.districts).toEqual([
      {
        id: 70000000,
        key: "capital-peak",
        name: "Capital Peak",
        hall: "capitalHall",
        maxHallLevel: 3,
      },
      {
        id: 70000001,
        key: "barbarian-camp",
        name: "Barbarian Camp",
        hall: "districtHall",
        maxHallLevel: 3,
        unlockedAt: 2,
      },
    ]);
  });

  it("gives each troop and spell level the district hall level it needs", () => {
    const warnings: string[] = [];
    const capital = readCapital(input(), texts, warnings);
    expect(capital.units).toEqual([
      // Standing from the start: its Barracks' levels need halls 1, 2 and 3.
      {
        key: "capital-battle-ram",
        name: "Battle Ram",
        kind: "troop",
        icon: { file: "sc/ui.sc", name: "icon_unit_battleram_cc" },
        building: "Ram Barracks",
        districtId: 70000001,
        hallLevels: [1, 2, 3],
      },
      // In a ruin the hall repairs at level 2; squads follow the Barracks level by level.
      {
        key: "capital-super-wizards",
        name: "Super Wizards",
        kind: "troop",
        building: "Wizard Barracks",
        districtId: 70000001,
        hallLevels: [2, 2],
      },
      {
        key: "capital-healing-spell",
        name: "Healing Spell",
        kind: "spell",
        building: "Heal Factory",
        districtId: 70000001,
        hallLevels: [2, 3],
      },
    ]);
    // A Cannon in both districts doesn't matter: only army buildings are placed.
    expect(warnings).toEqual([]);
  });

  it("refuses a district without its starting layout", () => {
    const broken = input();
    broken.layouts = new Map();
    expect(() => readCapital(broken, texts, [])).toThrow(/no starting layout level\/peak.json/);
  });
});
