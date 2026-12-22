import { describe, expect, it } from "vitest";
import { parseSupercellCsv } from "../pipeline/csv.ts";
import {
  buildBundle,
  readBuilderBaseStages,
  readMerges,
  readTexts,
} from "../pipeline/normalize.ts";
import { tables, texts } from "./fixtures.ts";

const { bundle, warnings } = buildBundle({
  tables,
  texts,
  fingerprint: "abc123",
  gameVersion: "17.0.1",
  appVersion: "17.0.5",
  extractedAt: "2026-12-17T00:00:00.000Z",
});
const item = (key: string) => {
  const found = bundle.items.find((i) => i.key === key);
  if (!found) throw new Error(`no item ${key}`);
  return found;
};

describe("buildBundle", () => {
  it("builds ids from each file's class base and row when it states none", () => {
    expect(item("barracks").id).toBe(1_000_000);
    expect(item("cannon").id).toBe(1_000_003);
    expect(item("barbarian").id).toBe(4_000_000);
    expect(item("bomb").id).toBe(12_000_000);
    expect(item("lightning-spell").id).toBe(26_000_000);
    expect(item("barbarian-king").id).toBe(28_000_000);
    // PhoenixEgg is skipped but still counts towards the row.
    expect(item("lassi").id).toBe(73_000_001);
    expect(item("giant-gauntlet").id).toBe(90_000_000);
    // OldGuardian is deprecated and skipped, but still counts towards the row.
    expect(item("smasher").id).toBe(107_000_002);
  });

  it("skips NPC, disabled, super and unproducible entries", () => {
    const keys = bundle.items.map((i) => i.key);
    expect(keys).not.toContain("goblin-hut");
    expect(keys).not.toContain("old-trap");
    expect(keys.some((k) => k.includes("super"))).toBe(false);
    // Super troops are listed by name instead, so profiles can tell them from new troops.
    expect(bundle.superTroops).toEqual(["Super Barbarian"]);
    expect(keys.some((k) => k.includes("ghost"))).toBe(false);
  });

  it("pairs super troops with the troop they boost", () => {
    expect(bundle.superTroopBoosts).toEqual({
      minHallLevel: 11,
      maxActive: 2,
      troops: [
        {
          id: 4_000_001,
          key: "super-barbarian",
          name: "Super Barbarian",
          tid: "TID_SUPER_BARBARIAN",
          icon: { file: "sc/ui.sc", name: "icon_unit_super_barbarian" },
          housingSpace: 5,
          original: 4_000_000,
          minOriginalLevel: 2,
        },
      ],
    });
  });

  it("lists seasonal troops with the Town Hall that sets each level", () => {
    expect(bundle.seasonalTroops).toEqual([
      {
        id: 4_000_003,
        key: "ice-wizard",
        name: "Ice Wizard",
        tid: "TID_ICE_WIZARD",
        kind: "troop",
        icon: { file: "sc/ui.sc", name: "icon_unit_icewizard" },
        housingSpace: 4,
        // Unlocked at hall 3 with level 1's "hall 1" raised to it; hall 99 is past the last hall.
        hallLevels: [3, 4],
      },
    ]);
    expect(bundle.items.map((i) => i.key)).not.toContain("ice-wizard");
  });

  it("skips a super troop licence for a troop that isn't one, with a warning", () => {
    const result = buildBundle({
      tables: {
        ...tables,
        superLicences: parseSupercellCsv(
          "Name,Original,MinOriginalLevel,Replacement\nString,String,int,String\nSuperGhost,Ghost,1,Ghost",
        ),
      },
      texts,
      fingerprint: "x",
      extractedAt: "2026-12-17T00:00:00Z",
    });
    expect(result.bundle.superTroopBoosts?.troops).toEqual([]);
    expect(result.warnings).toEqual([
      "super_licences/SuperGhost: unknown troop or missing level or housing, skipped",
    ]);
  });

  it("reads buildings as the cost of reaching each level", () => {
    expect(item("cannon")).toMatchObject({
      kind: "building",
      village: "home",
      size: 3,
      countByHall: [2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3],
      levels: [
        {
          level: 1,
          cost: [{ resource: "gold", amount: 250 }],
          durationSeconds: 10,
          hallLevel: 1,
          dps: 9,
        },
        {
          level: 2,
          cost: [{ resource: "gold", amount: 1000 }],
          durationSeconds: 900,
          hallLevel: 2,
        },
      ],
    });
  });

  it("carries blank hall counts forward", () => {
    expect(item("wall").countByHall?.slice(0, 4)).toEqual([0, 25, 50, 50]);
    expect(item("bomb").countByHall?.slice(0, 4)).toEqual([0, 0, 2, 2]);
  });

  it("carries a resource forward to levels that leave it blank", () => {
    expect(item("builders-hut").levels.map((l) => l.cost)).toEqual([
      [{ resource: "gems", amount: 250 }],
      [{ resource: "gold", amount: 1000 }],
      [{ resource: "gold", amount: 2000 }],
    ]);
  });

  it("keeps the wall's alternative resource", () => {
    expect(item("wall").levels[1]).toMatchObject({
      cost: [{ resource: "gold", amount: 1000 }],
      alternativeCost: [{ resource: "elixir", amount: 1000 }],
    });
  });

  it("shifts research costs so each level holds the cost of reaching it", () => {
    const levels = item("barbarian").levels;
    expect(levels.map((l) => l.cost)).toEqual([
      [],
      [{ resource: "elixir", amount: 100 }],
      [{ resource: "elixir", amount: 200 }],
    ]);
    expect(levels.map((l) => l.durationSeconds)).toEqual([0, 3_600, 7_200]);
  });

  it("derives research hall levels from the unlocking buildings", () => {
    // Level 1 from Barracks level 1 (TH1), later levels from Laboratory levels 2 (TH4).
    expect(item("barbarian").levels.map((l) => l.hallLevel)).toEqual([1, 4, 4]);
    // Spell level 1 from Spell Factory level 1 (TH5); level 2 needs lab 2 (TH4), never lower.
    expect(item("lightning-spell").levels.map((l) => l.hallLevel)).toEqual([5, 5]);
    expect(item("barbarian-king").levels.map((l) => l.hallLevel)).toEqual([7, 7, 8]);
    expect(item("lassi").levels.map((l) => l.hallLevel)).toEqual([14, 15]);
    expect(item("giant-gauntlet").levels.map((l) => l.hallLevel)).toEqual([8, 9]);
  });

  it("records the building level each research level needs", () => {
    const id = (key: string) => item(key).id;
    const requires = (key: string) => item(key).levels.map((l) => l.requires);
    expect(requires("barbarian")).toEqual([
      { id: id("barracks"), level: 1 },
      { id: id("laboratory"), level: 2 },
      { id: id("laboratory"), level: 2 },
    ]);
    expect(requires("lightning-spell")).toEqual([
      { id: id("spell-factory"), level: 1 },
      { id: id("laboratory"), level: 2 },
    ]);
    expect(requires("barbarian-king")).toEqual([
      { id: id("hero-hall"), level: 1 },
      { id: id("hero-hall"), level: 1 },
      { id: id("hero-hall"), level: 2 },
    ]);
    expect(requires("lassi")).toEqual([
      { id: id("pet-house"), level: 1 },
      { id: id("pet-house"), level: 2 },
    ]);
    expect(requires("giant-gauntlet")).toEqual([
      { id: id("blacksmith"), level: 1 },
      { id: id("blacksmith"), level: 2 },
    ]);
    // Buildings and traps need only a Town Hall.
    expect(item("cannon").levels.some((l) => l.requires)).toBe(false);
  });

  it("records what storages hold at each level", () => {
    expect(item("gold-storage").levels.map((l) => l.storage)).toEqual([
      { gold: 1_500 },
      { gold: 3_000 },
    ]);
    expect(item("cannon").levels.some((l) => l.storage)).toBe(false);
  });

  it("records army room, repeating blank cells from the row above", () => {
    expect(item("army-camp").levels.map((l) => l.capacity)).toEqual([
      { troops: 20 },
      { troops: 30 },
    ]);
    expect(item("dark-spell-factory").levels.map((l) => l.capacity)).toEqual([
      { spells: 1 },
      { spells: 1 },
    ]);
    expect(item("cannon").levels.some((l) => l.capacity)).toBe(false);
  });

  it("records the housing space of troops and spells", () => {
    expect(item("barbarian").housingSpace).toBe(1);
    expect(item("earthquake-spell").housingSpace).toBe(1);
    expect(item("cannon").housingSpace).toBeUndefined();
  });

  it("records spell damage, repeating blank cells from the level below", () => {
    expect(item("lightning-spell").levels.map((l) => l.spellDamage)).toEqual([
      { hits: 1, damage: 150 },
      { hits: 1, damage: 180 },
    ]);
    expect(item("earthquake-spell").levels.map((l) => l.spellDamage)).toEqual([
      { hits: 5, buildingPermil: 29 },
      { hits: 5, buildingPermil: 34 },
    ]);
  });

  it("reads loot rules, repeating blank hall cells", () => {
    expect(bundle.loot?.byHall.slice(0, 4)).toEqual([
      {
        storagePercent: 20,
        storageCap: 200_000,
        darkStoragePercent: 6,
        darkStorageCap: 2_000,
        warCap: 1_000,
        darkWarCap: 0,
      },
      {
        storagePercent: 20,
        storageCap: 200_000,
        darkStoragePercent: 6,
        darkStorageCap: 2_000,
        warCap: 2_500,
        darkWarCap: 0,
      },
      {
        storagePercent: 18,
        storageCap: 360_000,
        darkStoragePercent: 5,
        darkStorageCap: 2_400,
        warCap: 6_250,
        darkWarCap: 125,
      },
      {
        storagePercent: 18,
        storageCap: 360_000,
        darkStoragePercent: 5,
        darkStorageCap: 2_400,
        warCap: 6_250,
        darkWarCap: 125,
      },
    ]);
    expect(bundle.loot).toMatchObject({
      collectorPercent: 50,
      darkCollectorPercent: 75,
      hallDifference: { offset: 1, percent: [150, 100, 50] },
    });
  });

  it("reads the damage of equipment that strikes a building once", () => {
    // Levels 1 and 2 use ability level 1; level 3 uses level 3, whose blank damage repeats 2's.
    expect(item("fireball").levels.map((l) => l.strikeDamage)).toEqual([1500, 1500, 2000]);
    // An ability that fires nothing is no strike.
    expect(item("giant-gauntlet").levels.some((l) => l.strikeDamage)).toBe(false);
  });

  it("reads how defenses attack, and the Town Hall's weapon by level", () => {
    const extra = parseSupercellCsv(
      [
        "Name,TID,BuildingClass,BuildingLevel,BuildResource,BuildCost,TownHallLevel,Width,DPS,AttackRange,MinAttackRange,AirTargets,GroundTargets,TargetingConeAngle,AimRotateStep,AltAttackMode,AltAttackRange,AltAirTargets,NormalModeTID,AlternateModeTID,GearUpBuilding,Weapon",
        "String,String,String,int,String,int,int,int,int,int,int,boolean,boolean,int,int,boolean,int,boolean,String,String,String,String",
        "Bow,TID_BOW,Defense,1,Gold,100,1,3,50,1400,,FALSE,TRUE,,,TRUE,1150,TRUE,TID_BOW_GROUND,TID_BOW_BOTH,,",
        "Sweeper,TID_SWEEPER,Defense,1,Gold,100,1,2,,1500,100,TRUE,,105,45,,,,,,,",
        "Lobber,TID_LOBBER,Defense,1,Gold,100,1,3,10,1100,400,FALSE,TRUE,,,TRUE,1100,,,,Gear Lobber,",
        "Hall,TID_HALL,Town Hall,1,Gold,0,1,4,,,,,,,,,,,,,,",
        ",,,2,,1000,1,,,,,,,,,,,,,,,Zapper",
      ].join("\n"),
    );
    const buildings = {
      ...tables.buildings,
      entries: [
        ...tables.buildings.entries,
        ...extra.entries.map((entry, i) => ({
          ...entry,
          index: tables.buildings.entries.length + i,
        })),
      ],
    };
    const result = buildBundle({
      tables: { ...tables, buildings },
      texts: new Map([
        ...texts,
        ["TID_BOW_GROUND", "Ground Bow"],
        ["TID_BOW_BOTH", "Ground & Air Bow"],
        ["TID_ZAPPER", "Zapper"],
      ]),
      fingerprint: "x",
      extractedAt: "2026-12-17T00:00:00Z",
    });
    const built = (key: string) => result.bundle.items.find((i) => i.key === key);
    expect(built("bow")?.attack).toEqual({
      name: "Ground Bow",
      range: 14,
      air: false,
      ground: true,
      alternate: { name: "Ground & Air Bow", range: 11.5, air: true, ground: true },
    });
    expect(built("sweeper")?.attack).toEqual({
      range: 15,
      minRange: 1,
      air: true,
      ground: false,
      coneDegrees: 105,
      aimStepDegrees: 45,
    });
    expect(built("lobber")?.attack?.alternate).toEqual({
      range: 11,
      minRange: 4,
      air: false,
      ground: true,
      gearUp: true,
    });
    expect(built("hall")?.attack).toBeUndefined();
    expect(built("hall")?.levels.map((level) => level.attack)).toEqual([
      undefined,
      { name: "Zapper", range: 10, air: true, ground: true },
    ]);
    expect(item("cannon").attack).toBeUndefined();
  });

  it("defaults pets to dark elixir and reads equipment ore lists", () => {
    expect(item("lassi").levels[1]?.cost).toEqual([{ resource: "darkElixir", amount: 20_000 }]);
    expect(item("giant-gauntlet").levels[1]?.cost).toEqual([
      { resource: "shinyOre", amount: 120 },
      { resource: "starryOre", amount: 10 },
    ]);
  });

  it("records research icons from the game files", () => {
    expect(item("barbarian").icon).toEqual({ file: "sc/ui.sc", name: "icon_unit_barbarian" });
    expect(item("lightning-spell").icon).toBeUndefined();
  });

  it("records each building level's art, repeating blank cells from the row above", () => {
    expect(item("cannon").levels.map((level) => level.art)).toEqual([
      { file: "sc/buildings.sc", name: "cannon_lvl1", base: "cannon_base" },
      { file: "sc/buildings.sc", name: "cannon_lvl2", base: "cannon_base" },
    ]);
    expect(item("barracks").levels[0]?.art).toBeUndefined();
  });

  it("records the icons of the resources it uses", () => {
    expect(bundle.resourceIcons).toEqual({
      gold: { file: "sc/ui.sc", name: "icon_gold1" },
      shinyOre: { file: "sc/ui.sc", name: "herogear_resource_default" },
    });
  });

  it("separates builder base items that share a name", () => {
    expect(item("cannon-bb")).toMatchObject({ village: "builderBase", id: 1_000_009 });
  });

  it("reads the Builder Base's stages, repeating blank cells from the row above", () => {
    const cannon = item("cannon-bb").id;
    const lab = item("star-laboratory-bb").id;
    expect(item("builder-hall-bb").stage).toBe(1);
    expect(item("star-laboratory-bb").stage).toBeUndefined();
    expect(bundle.builderBaseStages).toEqual({
      defenses: [cannon],
      stages: [
        {
          stage: 1,
          limits: [
            {
              hall: 2,
              defenses: 3,
              traps: 2,
              buildings: [
                { id: cannon, count: 1 },
                { id: lab, count: 1 },
              ],
            },
            {
              hall: 3,
              defenses: 4,
              traps: 2,
              buildings: [
                { id: cannon, count: 1 },
                { id: lab, count: 1 },
              ],
            },
          ],
        },
        {
          stage: 2,
          limits: [
            {
              hall: 2,
              defenses: 2,
              traps: 1,
              buildings: [
                { id: cannon, count: 1 },
                { id: lab, count: 0 },
              ],
            },
            {
              hall: 3,
              defenses: 2,
              traps: 1,
              buildings: [
                { id: cannon, count: 2 },
                { id: lab, count: 0 },
              ],
            },
          ],
        },
      ],
    });
  });

  it("warns about a stage column that isn't a building", () => {
    const warnings: string[] = [];
    const stages = readBuilderBaseStages(
      {
        buildings: tables.buildings,
        builderBaseStages: parseSupercellCsv(
          "Name,BuilderHallLevel,Defenses,Traps,Old Hut\nString,int,int,int,int\n1,6,13,12,1",
        ),
      },
      [],
      warnings,
    );
    expect(stages.stages[0]?.limits[0]).toEqual({
      hall: 6,
      defenses: 13,
      traps: 12,
      buildings: [],
    });
    expect(warnings).toEqual(['bb_stages: unknown building "Old Hut", skipped']);
  });

  it("records which hero wears each piece of equipment, and how rare it is", () => {
    expect(item("giant-gauntlet")).toMatchObject({
      hero: item("barbarian-king").id,
      rarity: "epic",
    });
    expect(item("fireball").hero).toBeUndefined();
  });

  it("reads guardians, with levels from their upgrade track", () => {
    expect(item("longshot")).toEqual({
      id: 107_000_000,
      key: "longshot",
      name: "Longshot",
      tid: "TID_LONGSHOT",
      kind: "guardian",
      village: "home",
      icon: { file: "sc/ui.sc", name: "icon_unit_guardian_ranged" },
      levels: [
        { level: 1, cost: [], durationSeconds: 0, hallLevel: 3 },
        {
          level: 2,
          cost: [{ resource: "elixir", amount: 1000 }],
          durationSeconds: 93_600,
          hallLevel: 3,
        },
        {
          level: 3,
          cost: [{ resource: "elixir", amount: 2000 }],
          durationSeconds: 172_800,
          hallLevel: 4,
        },
      ],
    });
    expect(item("smasher").levels).toEqual([
      { level: 1, cost: [], durationSeconds: 0, hallLevel: 4 },
      { level: 2, cost: [{ resource: "gold", amount: 500 }], durationSeconds: 1_800, hallLevel: 4 },
    ]);
    expect(bundle.items.some((i) => i.name === "Old Guardian")).toBe(false);
  });

  it("warns about guardians whose upgrade track is missing or short", () => {
    const result = buildBundle({
      tables: {
        ...tables,
        guardians: parseSupercellCsv(
          [
            "Name,Level,TID,UpgradeData",
            "String,int,String,String",
            "Lost,1,TID_LOST,Nowhere",
            "Long,1,TID_LONG,GuardianSmasher",
            ",2,,",
            ",3,,",
          ].join("\n"),
        ),
      },
      texts,
      fingerprint: "x",
      extractedAt: "2026-12-17T00:00:00Z",
    });
    expect(result.warnings).toEqual([
      'guardians/Lost: unknown upgrade data "Nowhere", skipped',
      "guardians/Long: 3 levels but 1 upgrades; kept levels 1-2",
    ]);
    expect(result.bundle.items.find((i) => i.tid === "TID_LONG")?.levels).toHaveLength(2);
  });

  it("reads the helpers that speed up builders and research", () => {
    expect(bundle.helpers).toEqual([
      {
        id: 93_000_000,
        name: "Builder's Apprentice",
        tid: "TID_APPRENTICE",
        helps: "builder",
        cooldownSeconds: 82_800,
        levels: [
          { level: 1, hallLevel: 3, workSeconds: 3_600, multiplier: 1 },
          { level: 2, hallLevel: 4, workSeconds: 3_600, multiplier: 2 },
        ],
      },
      {
        id: 93_000_001,
        name: "Lab Assistant",
        tid: "TID_LAB_ASSISTANT",
        helps: "laboratory",
        cooldownSeconds: 82_800,
        levels: [{ level: 1, hallLevel: 2, workSeconds: 3_600, multiplier: 1 }],
      },
    ]);
  });

  it("reads the ore clan wars pay, repeating blank hall cells", () => {
    expect(bundle.warOre?.byHall.slice(0, 4)).toEqual([
      { shinyOre: 0, glowyOre: 0, starryOre: 0 },
      { shinyOre: 100, glowyOre: 0, starryOre: 0 },
      { shinyOre: 150, glowyOre: 10, starryOre: 2 },
      { shinyOre: 150, glowyOre: 10, starryOre: 2 },
    ]);
    expect(bundle.warOre?.percent).toEqual({ win: 100, draw: 75, lose: 50 });
  });

  it("records the source version and has no warnings for clean input", () => {
    expect(bundle).toMatchObject({
      fingerprint: "abc123",
      gameVersion: "17.0.1",
      appVersion: "17.0.5",
    });
    expect(warnings).toEqual([]);
  });

  it("reads potion strengths from the globals", () => {
    expect(bundle.boosts).toEqual({
      builders: { factor: 10, durationSeconds: 3_600 },
      laboratory: { factor: 24, durationSeconds: 3_600 },
      petHouse: { factor: 24, durationSeconds: 3_600 },
    });
  });

  it("reads supercharges onto their buildings, skipping ones not in the game yet", () => {
    const cannon = bundle.items.find((i) => i.key === "cannon");
    expect(cannon?.supercharges).toEqual([
      {
        level: 1,
        hallLevel: 2,
        durationSeconds: 86_400,
        cost: [{ resource: "gold", amount: 1_500 }],
      },
      {
        level: 2,
        hallLevel: 2,
        durationSeconds: 172_800,
        cost: [{ resource: "gold", amount: 1_200 }],
      },
    ]);
    const later = buildBundle({
      tables: {
        ...tables,
        miniLevels: parseSupercellCsv(
          "Name,Level,TargetBuilding,RequiredTownHallLevel,BuildResource,BuildCost\nString,int,String,int,String,int\nX,1,Spell Forge,100,Elixir,100\nY,1,Nothing,2,Gold,5\n",
        ),
      },
      texts,
      fingerprint: "abc123",
      extractedAt: "2026-12-17T00:00:00.000Z",
    });
    expect(later.bundle.items.find((i) => i.key === "spell-forge")?.supercharges).toBeUndefined();
    expect(later.warnings).toEqual([
      "miniLevels/X: needs hall 100, skipped",
      'miniLevels/Y: no building "Nothing", skipped',
    ]);
  });

  it("reads merges onto the level that makes them, counting repeats", () => {
    const items = structuredClone(bundle.items);
    const warnings: string[] = [];
    const buildings = parseSupercellCsv(
      [
        "Name,BuildingLevel,MergeRequirement",
        "String,int,String",
        "Cannon,1,",
        ",2,",
        "Laboratory,1,Cannon:2:0;Cannon:2:0;Barrack:2:1",
        ",2,Ghost Hut:1:0",
        "Spell Forge,1,Nothing:1:0",
      ].join("\n"),
    );
    const byName = new Map(tables.buildings.entries.map((e) => [e.name, e]));
    const idOf = (key: string) => items.find((i) => i.key === key)?.id;
    readMerges(buildings, byName, items, warnings);
    const lab = items.find((i) => i.key === "laboratory");
    expect(lab?.levels[0]?.merges).toEqual([
      { id: idOf("cannon"), level: 2, count: 2 },
      { id: idOf("barracks"), level: 2, count: 1 },
    ]);
    expect(warnings).toEqual([
      'buildings/Laboratory: level 2 merges unknown "Ghost Hut:1:0", skipped',
      'buildings/Spell Forge: level 1 merges unknown "Nothing:1:0", skipped',
    ]);
    expect(lab?.levels[1]?.merges).toBeUndefined();
  });

  it("reads gem prices for time and resources from the globals, in order", () => {
    expect(bundle.gemPrices).toEqual({
      time: {
        home: [
          { at: 60, gems: 1 },
          { at: 3_600, gems: 20 },
          { at: 86_400, gems: 260 },
        ],
        builderBase: [{ at: 3_600, gems: 10 }],
      },
      resources: {
        gold: [
          { at: 100, gems: 1 },
          { at: 1_000, gems: 5 },
        ],
        elixir: [
          { at: 100, gems: 1 },
          { at: 1_000, gems: 5 },
        ],
        darkElixir: [{ at: 1, gems: 1 }],
        glowyOre: [{ at: 1, gems: 3 }],
      },
    });
  });

  it("reads the Clock Tower's boost and potion from the globals", () => {
    expect(bundle.clockTower).toEqual({
      factor: 10,
      durationSecondsByLevel: [14 * 60, 16 * 60],
      cooldownSeconds: 22 * 3_600,
      potionSeconds: 1_800,
    });
  });

  it("fails loudly on a missing potion global", () => {
    const globals = parseSupercellCsv(
      "Name,NumberValue\nString,int\nBOOSTER_BUILDERS_SPEEDUP,10\n",
    );
    expect(() =>
      buildBundle({
        tables: { ...tables, globals },
        texts,
        fingerprint: "abc123",
        extractedAt: "2026-12-17T00:00:00.000Z",
      }),
    ).toThrow(/globals: missing BOOSTER_BUILDERS_DURATION/);
  });

  it("carries a hall requirement down to levels that leave it blank", () => {
    const { bundle } = buildBundle({
      tables: {
        ...tables,
        traps: parseSupercellCsv(
          "Name,TID,BuildResource,BuildCost,TownHallLevel\nString,String,String,int,int\nX,T,Gold,5,2\n,,,6,\n,,,7,4",
        ),
      },
      texts,
      fingerprint: "x",
      extractedAt: "2026-12-17T00:00:00Z",
    });
    const levels = bundle.items.find((i) => i.key === "x")?.levels;
    expect(levels?.map((l) => l.hallLevel)).toEqual([2, 2, 4]);
  });

  it("drops levels behind a sentinel hall requirement, with a warning", () => {
    const sentinel = {
      ...tables,
      traps: parseSupercellCsv(
        "Name,TID,BuildResource,BuildCost,TownHallLevel\nString,String,String,int,int\nX,T,Gold,5,2\n,,,6,1000\nY,U,Gold,5,1000",
      ),
    };
    const result = buildBundle({
      tables: sentinel,
      texts,
      fingerprint: "x",
      extractedAt: "2026-12-17T00:00:00Z",
    });
    const keys = result.bundle.items.map((i) => i.key);
    expect(result.bundle.items.find((i) => i.key === "x")?.levels).toHaveLength(1);
    expect(keys).not.toContain("y");
    expect(result.warnings).toEqual([
      "trap X: level 2 needs hall 1000; kept levels 1-1",
      "trap Y: level 1 needs hall 1000; skipped",
    ]);
  });

  it("takes ids from a GlobalID column where a file has one", () => {
    const stated = (ids: string) => ({
      ...tables,
      traps: parseSupercellCsv(
        `Name,GlobalID,TID,BuildResource,BuildCost,TownHallLevel\nString,int,String,String,int,int\nX,${ids},T,Gold,5,1`,
      ),
    });
    const result = buildBundle({
      tables: stated("12000007"),
      texts,
      fingerprint: "x",
      extractedAt: "2026-12-17T00:00:00Z",
    });
    expect(result.bundle.items.find((i) => i.key === "x")?.id).toBe(12_000_007);
    expect(() =>
      buildBundle({
        tables: stated("4000007"),
        texts,
        fingerprint: "x",
        extractedAt: "2026-12-17T00:00:00Z",
      }),
    ).toThrow(/trap\/X: GlobalID 4000007 is outside its class/);
  });

  it("numbers levels as VisualLevel states them", () => {
    const heroes = (levels: string[]) =>
      parseSupercellCsv(
        [
          "Name,TID,VillageType,UpgradeResource,RequiredTownHallLevel,UpgradeCost,VisualLevel",
          "String,String,int,String,int,int,int",
          `Copter,TID_COPTER,,Elixir,8,100,${levels[0]}`,
          `,,,,8,200,${levels[1]}`,
          `,,,,9,,${levels[2]}`,
        ].join("\n"),
      );
    const build = (levels: string[]) =>
      buildBundle({
        tables: { ...tables, heroes: heroes(levels) },
        texts: new Map([...texts, ["TID_COPTER", "Copter"]]),
        fingerprint: "x",
        extractedAt: "2026-12-17T00:00:00Z",
      });
    const late = build(["15", "16", "17"]);
    expect(late.bundle.items.find((i) => i.key === "copter")?.levels).toEqual([
      { level: 15, cost: [], durationSeconds: 0, hallLevel: 8 },
      { level: 16, cost: [{ resource: "elixir", amount: 100 }], durationSeconds: 0, hallLevel: 8 },
      { level: 17, cost: [{ resource: "elixir", amount: 200 }], durationSeconds: 0, hallLevel: 9 },
    ]);
    // The test's heroes table has no Barbarian King, which the fixture equipment names.
    const ours = (warnings: string[]) => warnings.filter((w) => w.startsWith("heroes/"));
    expect(ours(late.warnings)).toEqual([]);
    // Numbers that skip a level are ignored: rows count up from 1.
    const odd = build(["15", "17", "18"]);
    expect(odd.bundle.items.find((i) => i.key === "copter")?.levels.map((l) => l.level)).toEqual([
      1, 2, 3,
    ]);
    expect(ours(odd.warnings)).toEqual([
      "heroes/Copter: VisualLevel doesn't count up one row at a time, ignored",
    ]);
  });

  it("qualifies keys shared across kinds", () => {
    const shared = {
      ...tables,
      traps: parseSupercellCsv(
        "Name,TID,BuildResource,BuildCost,TownHallLevel\nString,String,String,int,int\nKingTrap,TID_KING,Gold,5,1",
      ),
    };
    const keys = buildBundle({
      tables: shared,
      texts,
      fingerprint: "x",
      extractedAt: "2026-12-17T00:00:00Z",
    }).bundle.items.map((i) => i.key);
    expect(keys).toContain("barbarian-king-hero");
    expect(keys).toContain("barbarian-king-trap");
  });

  it("skips a later copy of an entry of the same kind and name, with a warning", () => {
    const copied = {
      ...tables,
      characters: parseSupercellCsv(
        [
          ...tables.characters.columns.join(",").split("\n"),
          "String,String,int,String,int,String,int,int,int,int,int,boolean,boolean,String,String",
          "Barbarian,TID_BARBARIAN,,Barrack,1,Elixir,1,100,1,45,9,,,,",
          ",,,,,,2,200,2,54,11,,,,",
          "UnusedPrototype,TID_BARBARIAN,,Barrack,1,Elixir,1,,,1,1,,,,",
        ].join("\n"),
      ),
      superLicences: parseSupercellCsv("Name,Original\nString,String"),
    };
    const result = buildBundle({
      tables: copied,
      texts,
      fingerprint: "x",
      extractedAt: "2026-12-17T00:00:00Z",
    });
    const barbarians = result.bundle.items.filter((i) => i.name === "Barbarian");
    expect(barbarians.map((i) => [i.key, i.levels.length])).toEqual([["barbarian", 2]]);
    expect(result.warnings).toEqual([
      expect.stringMatching(/^troop Barbarian .*repeats an earlier/),
    ]);
  });

  it("fails loudly on an unknown resource", () => {
    const broken = {
      ...tables,
      traps: parseSupercellCsv(
        "Name,TID,BuildResource,BuildCost\nString,String,String,int\nX,T,Mana,5",
      ),
    };
    expect(() =>
      buildBundle({ tables: broken, texts, fingerprint: "x", extractedAt: "2026-12-17T00:00:00Z" }),
    ).toThrow(/unknown resource "Mana"/);
  });
});

describe("readTexts", () => {
  it("maps text ids to English", () => {
    const table = parseSupercellCsv(
      '"TID","EN","FR"\n"String","String","String"\n"TID_A","Cannon","Canon"',
    );
    expect(readTexts(table).get("TID_A")).toBe("Cannon");
  });
});
