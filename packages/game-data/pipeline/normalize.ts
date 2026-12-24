import { z } from "zod";
import {
  ArtRef,
  type Attack,
  type AttackMode,
  type Boosts,
  type BuilderBaseStages,
  type CapitalDistrict,
  type CapitalUnit,
  ClanCapital,
  type ClockTower,
  type Cost,
  GameDataBundle,
  GemPrices,
  type GemScale,
  type HallLoot,
  type Helper,
  type Kind,
  LevelArt,
  type LootRules,
  type Resource,
  type SeasonalTroop,
  type StageLimits,
  type SuperTroop,
  type SuperTroopBoosts,
  type Upgradable,
  type UpgradeLevel,
  type Village,
  type WarOre,
} from "../src/index.ts";
import { type Cell, type CsvEntry, type CsvRow, type CsvTable, entryValue } from "./csv.ts";
import type { CapitalFile, DataFile } from "./files.ts";

export type Tables = Record<Exclude<DataFile, "texts">, CsvTable>;

export interface BundleInput {
  tables: Tables;
  /** English text by text id (TID). */
  texts: ReadonlyMap<string, string>;
  fingerprint: string;
  gameVersion?: string;
  appVersion?: string;
  extractedAt: string;
  /** The Clan Capital's files; bundles leave the capital out without them. */
  capital?: CapitalInput;
}

export interface BundleResult {
  bundle: GameDataBundle;
  /** Entries skipped or patched up, for a human to review with each data update. */
  warnings: string[];
}

/** Each file's class base: global ids of its entries fall in `[base, base + 1_000_000)`. */
const ID_BASE = {
  buildings: 1_000_000,
  characters: 4_000_000,
  traps: 12_000_000,
  spells: 26_000_000,
  heroes: 28_000_000,
  pets: 73_000_000,
  equipment: 90_000_000,
  guardians: 107_000_000,
  helpers: 93_000_000,
} as const;

const RESOURCES: Readonly<Record<string, Resource>> = {
  Gold: "gold",
  Elixir: "elixir",
  DarkElixir: "darkElixir",
  Diamonds: "gems",
  Gold2: "builderGold",
  Elixir2: "builderElixir",
  CommonOre: "shinyOre",
  RareOre: "glowyOre",
  EpicOre: "starryOre",
};

/** Buildings whose levels set the hall requirement of research, found by their English name. */
const UNLOCK_BUILDINGS = {
  lab: "Laboratory",
  starLab: "Star Laboratory",
  blacksmith: "Blacksmith",
  petHouse: "Pet House",
  heroHall: "Hero Hall",
} as const;

/** Building columns holding army room, by the bundle's name for it. */
const CAPACITY_COLUMNS = {
  troops: "HousingSpace",
  spells: "HousingSpaceAlt",
  siegeMachines: "HousingSpaceSiege",
} as const;

const SKIPPED_BUILDING_CLASSES = new Set(["Npc", "NonFunctional", "Npc Town Hall"]);
/** Pets that are not upgradable companions. */
const SKIPPED_PETS = new Set(["PhoenixEgg"]);

export class PipelineError extends Error {
  constructor(context: string, message: string) {
    super(`${context}: ${message}`);
    this.name = "PipelineError";
  }
}

/**
 * An entry's global id, the `data` of the in-game village export. Newer files state it in a
 * `GlobalID` column and are no longer in id order; older ones leave it to the row: the file's class
 * base plus the entry's row among the file's entries.
 */
export function globalIdOf(base: number, entry: CsvEntry, context: string): number {
  const stated = entryValue(entry, "GlobalID");
  if (stated === undefined) return base + entry.index;
  if (typeof stated !== "number" || stated < base || stated >= base + 1_000_000) {
    throw new PipelineError(`${context}/${entry.name}`, `GlobalID ${stated} is outside its class`);
  }
  return stated;
}

const int = (row: CsvRow | undefined, column: string): number | undefined => {
  const value = row?.[column];
  return typeof value === "number" ? value : undefined;
};

const text = (value: Cell | undefined): string | undefined =>
  value === undefined ? undefined : String(value);

/** The game states ranges in hundredths of a tile. */
const tiles = (value: number | undefined) =>
  value !== undefined && value > 0 ? value / 100 : undefined;

const durationOf = (row: CsvRow | undefined): number => {
  for (const prefix of ["BuildTime", "UpgradeTime"]) {
    const parts = ["D", "H", "M", "S"].map((unit) => int(row, `${prefix}${unit}`));
    if (parts.some((part) => part !== undefined)) {
      const [d = 0, h = 0, m = 0, s = 0] = parts;
      return d * 86_400 + h * 3_600 + m * 60 + s;
    }
  }
  return 0;
};

const villageOf = (entry: CsvEntry): Village | null => {
  const type = entryValue(entry, "VillageType") ?? 0;
  if (type === 0) return "home";
  if (type === 1) return "builderBase";
  return null;
};

const slug = (value: string) =>
  value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function buildBundle(input: BundleInput): BundleResult {
  const { tables, texts } = input;
  const warnings: string[] = [];
  const items: Upgradable[] = [];

  const nameOf = (entry: CsvEntry) => {
    const tid = text(entryValue(entry, "TID"));
    return { tid, name: (tid && texts.get(tid)) || entry.name };
  };

  const resource = (name: Cell | undefined, context: string): Resource => {
    const resolved = name === undefined ? undefined : RESOURCES[String(name)];
    if (!resolved) throw new PipelineError(context, `unknown resource "${name}"`);
    return resolved;
  };

  const cost = (amount: number | undefined, resourceName: Cell | undefined, context: string) =>
    amount ? [{ resource: resource(resourceName, context), amount } satisfies Cost] : [];

  // Hall requirements of research come from the levels of the building that unlocks it.
  const buildingsByName = new Map(tables.buildings.entries.map((e) => [e.name, e]));
  const buildingsByEnglishName = new Map(tables.buildings.entries.map((e) => [nameOf(e).name, e]));
  const unlockBuilding = (key: keyof typeof UNLOCK_BUILDINGS) => {
    const entry = buildingsByEnglishName.get(UNLOCK_BUILDINGS[key]);
    if (!entry) throw new PipelineError("buildings", `missing ${UNLOCK_BUILDINGS[key]}`);
    return entry;
  };
  const hallForBuildingLevel = (building: CsvEntry | undefined, level: number | undefined) => {
    if (!building || level === undefined || level < 1) return undefined;
    return int(building.rows[level - 1], "TownHallLevel");
  };

  // Maximum counts per hall level. A blank cell repeats the level below; counts never go down.
  const countsByName = new Map<string, number[]>();
  for (const column of tables.townHallLevels.columns.slice(1)) {
    let previous = 0;
    const counts = tables.townHallLevels.entries.map((entry) => {
      previous = int(entry.rows[0], column) ?? previous;
      return previous;
    });
    if (counts.some((count) => count > 0)) countsByName.set(column, counts);
  }

  // Hall levels above the last real one are sentinels (e.g. 1000) for "not reached by upgrading".
  const maxHall = tables.townHallLevels.entries.length;

  /** An entry's icon, from the `IconSWF` and `IconExportName` columns of research files. */
  const iconOf = (entry: CsvEntry): ArtRef | undefined | null => {
    const file = text(entryValue(entry, "IconSWF"));
    const name = text(entryValue(entry, "IconExportName"));
    if (!file || !name) return undefined;
    const ref = ArtRef.safeParse({ file, name });
    return ref.success ? ref.data : null;
  };

  /** A mode's name, when its text id has English text. */
  const modeName = (tid: Cell | undefined) => {
    const name = tid === undefined ? undefined : texts.get(String(tid));
    return name ? { name } : {};
  };

  /** How a defense attacks, from its first row (ranges don't change with level). */
  const attackOf = (entry: CsvEntry): Attack | undefined => {
    const value = (column: string) => entryValue(entry, column);
    const range = tiles(int(entry.rows[0], "AttackRange"));
    if (range === undefined) return undefined;
    const minRange = tiles(int(entry.rows[0], "MinAttackRange"));
    const air = value("AirTargets") === true;
    const ground = value("GroundTargets") === true;
    const cone = int(entry.rows[0], "TargetingConeAngle");
    const aimStep = int(entry.rows[0], "AimRotateStep");
    const altRange =
      value("AltAttackMode") === true ? tiles(int(entry.rows[0], "AltAttackRange")) : undefined;
    const altAir = value("AltAirTargets");
    const altGround = value("AltGroundTargets");
    return {
      ...modeName(value("NormalModeTID")),
      range,
      ...(minRange !== undefined && minRange < range ? { minRange } : {}),
      air,
      ground,
      ...(cone !== undefined && cone > 0 && cone < 360
        ? {
            coneDegrees: cone,
            ...(aimStep !== undefined && aimStep > 0 && 360 % aimStep === 0
              ? { aimStepDegrees: aimStep }
              : {}),
          }
        : {}),
      ...(altRange !== undefined
        ? {
            alternate: {
              ...modeName(value("AlternateModeTID")),
              range: altRange,
              ...(minRange !== undefined && minRange < altRange ? { minRange } : {}),
              air: typeof altAir === "boolean" ? altAir : air,
              ground: typeof altGround === "boolean" ? altGround : ground,
              ...(value("GearUpBuilding") !== undefined ? { gearUp: true } : {}),
            },
          }
        : {}),
    };
  };

  // Town Hall weapons, by the name a Town Hall level gives in its `Weapon` column. Weapons that
  // only heal (they target damaged buildings) don't attack, so they aren't one.
  const weapons = new Map<string, AttackMode>();
  for (const entry of tables.weapons.entries) {
    const row = entry.rows[0];
    const range = tiles(int(row, "AttackRange"));
    if (!range || row?.OnlyHealDamagedTargets === true) continue;
    weapons.set(entry.name, {
      ...modeName(row?.TID),
      range,
      air: row?.AirTargets === true,
      ground: row?.GroundTargets === true,
    });
  }

  const push = (
    entry: CsvEntry,
    base: number,
    kind: Kind,
    village: Village,
    allLevels: UpgradeLevel[],
    extra: Partial<
      Pick<
        Upgradable,
        | "size"
        | "countByHall"
        | "housingSpace"
        | "donatable"
        | "attack"
        | "stage"
        | "hero"
        | "rarity"
      >
    > = {},
  ) => {
    const { tid, name } = nameOf(entry);
    const icon = iconOf(entry);
    if (icon === null) warnings.push(`${kind} ${entry.name}: unreadable icon reference, skipped`);
    const firstUnreachable = allLevels.findIndex((level) => level.hallLevel > maxHall);
    const levels = firstUnreachable === -1 ? allLevels : allLevels.slice(0, firstUnreachable);
    if (firstUnreachable !== -1) {
      const unreachable = allLevels[firstUnreachable] as UpgradeLevel;
      warnings.push(
        `${kind} ${entry.name}: level ${unreachable.level} needs hall ${unreachable.hallLevel}; ` +
          (levels.length
            ? `kept levels ${levels[0]?.level}-${levels[levels.length - 1]?.level}`
            : "skipped"),
      );
      if (!levels.length) return;
    }
    items.push({
      id: globalIdOf(base, entry, kind),
      key: slug(name) + (village === "builderBase" ? "-bb" : ""),
      name,
      ...(tid ? { tid } : {}),
      kind,
      village,
      ...extra,
      ...(icon ? { icon } : {}),
      levels,
    });
  };

  // Buildings and traps: each row is the cost to build or reach that level.
  const placed = (table: "buildings" | "traps", entry: CsvEntry, village: Village) => {
    const context = `${table}/${entry.name}`;
    // A blank resource cell means "same as the level above" (Builder's Huts switch from gems to
    // gold at level 2 and leave later rows blank).
    let resourceName = entryValue(entry, "BuildResource");
    let hall = 1;
    // Art cells left blank repeat the row above, too.
    const art: Record<"file" | "name" | "base", string | undefined> = {
      file: undefined,
      name: undefined,
      base: undefined,
    };
    let badArt = false;
    // Army room left blank repeats the row above too (the Dark Spell Factory states its one slot
    // on level 1 only).
    const room: Partial<Record<keyof typeof CAPACITY_COLUMNS, number>> = {};
    const levels = entry.rows.map((row, i): UpgradeLevel => {
      const level = i + 1;
      const stated = int(row, "BuildingLevel");
      if (stated !== undefined && stated !== level) {
        throw new PipelineError(context, `row ${level} says it is level ${stated}`);
      }
      resourceName = row.BuildResource ?? resourceName;
      art.file = text(row.SWF) ?? art.file;
      art.name = text(row.ExportName) ?? art.name;
      art.base = text(row.ExportNameBase) ?? art.base;
      const look = art.file && art.name ? LevelArt.safeParse(art) : undefined;
      if (look && !look.success) badArt = true;
      // Left blank when it's the same as the level before.
      hall = Math.max(1, int(row, "TownHallLevel") ?? hall);
      const alternative = row.AltBuildResource;
      const storage: Partial<Record<Resource, number>> = {};
      for (const [name, resource] of Object.entries(RESOURCES)) {
        const amount = int(row, `MaxStored${name}`);
        if (amount && amount > 0) storage[resource] = amount;
      }
      for (const [key, column] of Object.entries(CAPACITY_COLUMNS)) {
        room[key as keyof typeof CAPACITY_COLUMNS] =
          int(row, column) ?? room[key as keyof typeof CAPACITY_COLUMNS];
      }
      const capacity = Object.fromEntries(
        Object.entries(room).filter(([, amount]) => amount !== undefined && amount > 0),
      );
      const weaponName = text(row.Weapon);
      const weapon = weaponName === undefined ? undefined : weapons.get(weaponName);
      if (
        weaponName !== undefined &&
        !weapon &&
        !tables.weapons.entries.some((w) => w.name === weaponName)
      ) {
        warnings.push(`${context}: level ${level} has unknown weapon "${weaponName}"`);
      }
      return {
        level,
        cost: cost(int(row, "BuildCost"), resourceName, context),
        ...(alternative !== undefined
          ? { alternativeCost: cost(int(row, "BuildCost"), alternative, context) }
          : {}),
        durationSeconds: durationOf(row),
        hallLevel: hall,
        ...(int(row, "Hitpoints") !== undefined ? { hitpoints: int(row, "Hitpoints") } : {}),
        ...((int(row, "DPS") ?? int(row, "Damage")) !== undefined
          ? { dps: int(row, "DPS") ?? int(row, "Damage") }
          : {}),
        ...(look?.success ? { art: look.data } : {}),
        ...(Object.keys(storage).length ? { storage } : {}),
        ...(Object.keys(capacity).length ? { capacity } : {}),
        ...(weapon ? { attack: weapon } : {}),
      };
    });
    if (badArt) warnings.push(`${context}: unreadable art reference, skipped`);
    const size = int(entry.rows[0], "Width");
    const counts = countsByName.get(entry.name);
    const attack = table === "buildings" ? attackOf(entry) : undefined;
    const stage = village === "builderBase" ? int(entry.rows[0], "Stage") : undefined;
    push(entry, ID_BASE[table], table === "buildings" ? "building" : "trap", village, levels, {
      ...(size ? { size } : {}),
      ...(counts ? { countByHall: counts } : {}),
      ...(attack ? { attack } : {}),
      ...(stage && stage > 0 ? { stage } : {}),
    });
  };

  for (const entry of tables.buildings.entries) {
    const village = villageOf(entry);
    const buildingClass = text(entryValue(entry, "BuildingClass")) ?? "";
    if (!village || SKIPPED_BUILDING_CLASSES.has(buildingClass) || entry.name.includes("Unused")) {
      continue;
    }
    placed("buildings", entry, village);
  }

  for (const entry of tables.traps.entries) {
    const village = villageOf(entry);
    if (!village || entryValue(entry, "Disabled") || entryValue(entry, "EnabledByCalendar"))
      continue;
    placed("traps", entry, village);
  }

  /**
   * Research-style items (troops, spells, heroes, pets, equipment) store on row N the cost and time
   * of going from level N to N + 1. Shift them so that every level holds the cost of reaching it.
   */
  /**
   * What a research level needs: a level of the building that unlocks or upgrades it (from which
   * the hall level follows), or just a hall level.
   */
  interface Need {
    building?: CsvEntry | undefined;
    level?: number | undefined;
    hall?: number | undefined;
  }

  const research = (
    context: string,
    entry: CsvEntry,
    costOf: (row: CsvRow) => Cost[],
    needOf: (row: CsvRow, index: number) => Need,
    stats = true,
  ): UpgradeLevel[] | null => {
    let previousHall = 1;
    const levels: UpgradeLevel[] = [];
    const numbers = levelNumbers(entry, context);
    for (const [i, row] of entry.rows.entries()) {
      const need = needOf(row, i);
      const hall = need.hall ?? hallForBuildingLevel(need.building, need.level);
      if (hall === undefined && i === 0) {
        warnings.push(`${context}: no hall requirement for level 1, skipped`);
        return null;
      }
      previousHall = Math.max(previousHall, hall ?? previousHall);
      const below = entry.rows[i - 1];
      levels.push({
        level: numbers[i] as number,
        cost: below ? costOf(below) : [],
        durationSeconds: below ? durationOf(below) : 0,
        hallLevel: previousHall,
        ...(need.building && need.level && need.level > 0
          ? {
              requires: {
                id: globalIdOf(ID_BASE.buildings, need.building, "buildings"),
                level: need.level,
              },
            }
          : {}),
        ...(stats && int(row, "Hitpoints") !== undefined
          ? { hitpoints: int(row, "Hitpoints") }
          : {}),
        ...(stats && int(row, "DPS") !== undefined ? { dps: int(row, "DPS") } : {}),
      });
    }
    return levels;
  };

  /**
   * The level each row is. Rows count up from 1, except where `VisualLevel` says otherwise: Builder
   * Base troops unlocked later start higher (the Power P.E.K.K.A at 13), and so does the Battle
   * Copter. Numbers that don't rise one row at a time are ignored, with a warning.
   */
  const levelNumbers = (entry: CsvEntry, context: string): number[] => {
    const counted = entry.rows.map((_, i) => i + 1);
    const stated = entry.rows.map((row) => int(row, "VisualLevel"));
    if (stated.every((level) => level === undefined)) return counted;
    const first = stated[0];
    if (first === undefined || first < 1 || stated.some((level, i) => level !== first + i)) {
      warnings.push(`${context}: VisualLevel doesn't count up one row at a time, ignored`);
      return counted;
    }
    return stated as number[];
  };

  const upgradeCost = (entry: CsvEntry, context: string, fallbackResource?: string) => {
    const resourceName = entryValue(entry, "UpgradeResource") ?? fallbackResource;
    return (row: CsvRow) =>
      cost(int(row, "UpgradeCost"), row.UpgradeResource ?? resourceName, context);
  };

  /**
   * Housing space is stated on level 1 and holds until a level states another, which that level
   * and those above it then carry.
   */
  const housing = (entry: CsvEntry, levels: UpgradeLevel[]) => {
    const space = int(entry.rows[0], "HousingSpace");
    if (!space || space <= 0) return {};
    let current = space;
    for (const [i, level] of levels.entries()) {
      current = int(entry.rows[i], "HousingSpace") || current;
      if (current !== space) level.housingSpace = current;
    }
    return {
      housingSpace: space,
      ...(entryValue(entry, "DisableDonate") ? { donatable: false as const } : {}),
    };
  };

  // Super troops are timed boosts of a troop, not upgrades: list their names only.
  const superTroops: string[] = [];
  const superEntries = new Map<string, CsvEntry>();
  for (const entry of tables.characters.entries) {
    const village = villageOf(entry);
    if (village === "home" && entryValue(entry, "EnabledBySuperLicence")) {
      superTroops.push(nameOf(entry).name);
      superEntries.set(entry.name, entry);
    }
    if (
      !village ||
      entryValue(entry, "DisableProduction") ||
      entryValue(entry, "EnabledBySuperLicence") ||
      entryValue(entry, "EnabledByCalendar")
    ) {
      continue;
    }
    const context = `characters/${entry.name}`;
    const lab = unlockBuilding(village === "home" ? "lab" : "starLab");
    const production = buildingsByName.get(text(entryValue(entry, "ProductionBuilding")) ?? "");
    const unlockLevel = int(entry.rows[0], "BarrackLevel");
    const levels = research(context, entry, upgradeCost(entry, context), (row, i) =>
      i === 0
        ? { building: production, level: unlockLevel }
        : { building: lab, level: int(row, "LaboratoryLevel") },
    );
    if (levels) push(entry, ID_BASE.characters, "troop", village, levels, housing(entry, levels));
  }

  for (const entry of tables.spells.entries) {
    const village = villageOf(entry);
    if (
      !village ||
      entryValue(entry, "DisableProduction") ||
      entryValue(entry, "EnabledByCalendar")
    ) {
      continue;
    }
    const context = `spells/${entry.name}`;
    const lab = unlockBuilding("lab");
    const production = buildingsByName.get(text(entryValue(entry, "ProductionBuilding")) ?? "");
    const unlockLevel = int(entry.rows[0], "SpellForgeLevel");
    const levels = research(
      context,
      entry,
      upgradeCost(entry, context),
      (row, i) => {
        if (i === 0) return { building: production, level: unlockLevel };
        const byHall = int(row, "UpgradeLevelByTH");
        return byHall !== undefined
          ? { hall: byHall }
          : { building: lab, level: int(row, "LaboratoryLevel") };
      },
      false,
    );
    if (levels) {
      // Blank damage cells repeat the level below.
      let hits: number | undefined;
      let damage: number | undefined;
      let buildingPermil: number | undefined;
      for (const [i, row] of entry.rows.entries()) {
        hits = int(row, "NumberOfHits") ?? hits;
        damage = int(row, "Damage") ?? damage;
        buildingPermil = int(row, "BuildingDamagePermil") ?? buildingPermil;
        const level = levels[i];
        if (!level || !hits || !(damage || buildingPermil)) continue;
        level.spellDamage = {
          hits,
          ...(damage ? { damage } : {}),
          ...(buildingPermil ? { buildingPermil } : {}),
        };
      }
      push(entry, ID_BASE.spells, "spell", village, levels, housing(entry, levels));
    }
  }

  for (const entry of tables.heroes.entries) {
    const village = villageOf(entry);
    if (!village || entryValue(entry, "Deprecated")) continue;
    const context = `heroes/${entry.name}`;
    // Older game versions have no Hero Hall: their heroes need only a Town Hall.
    const heroHall =
      village === "home" ? buildingsByEnglishName.get(UNLOCK_BUILDINGS.heroHall) : undefined;
    const levels = research(context, entry, upgradeCost(entry, context), (row) => ({
      hall: int(row, "RequiredTownHallLevel"),
      ...(heroHall ? { building: heroHall, level: int(row, "RequiredHeroTavernLevel") } : {}),
    }));
    if (levels) push(entry, ID_BASE.heroes, "hero", village, levels);
  }

  for (const entry of tables.pets.entries) {
    if (entryValue(entry, "Deprecated") || SKIPPED_PETS.has(entry.name)) continue;
    const context = `pets/${entry.name}`;
    const petHouse = unlockBuilding("petHouse");
    const levels = research(context, entry, upgradeCost(entry, context, "DarkElixir"), (row) => ({
      building: petHouse,
      level: int(row, "LaboratoryLevel"),
    }));
    if (levels) push(entry, ID_BASE.pets, "pet", "home", levels);
  }

  const abilities = new Map(tables.abilities.entries.map((entry) => [entry.name, entry]));
  /**
   * Hitpoints the equipment's ability takes off a building, by equipment level, when that ability
   * is a one-off strike: tapped once, it fires a projectile with `Damage` at a building. Each
   * equipment level names its ability level (`MainAbilityLevels`; blank repeats the row above),
   * and blank damage cells repeat the ability level below.
   */
  const strikeDamage = (entry: CsvEntry): (number | undefined)[] => {
    const name = text(entryValue(entry, "MainAbilities"))?.split(";")[0] ?? "";
    const ability = abilities.get(name);
    const strike =
      ability &&
      entryValue(ability, "ActiveAfterPlayerInput") === true &&
      entryValue(ability, "MaxActivations") === 1 &&
      entryValue(ability, "ProjectileOnActivation") !== undefined &&
      entryValue(ability, "PreferedTargetBuildingClass") !== undefined;
    if (!ability || !strike) return [];
    const byAbilityLevel: (number | undefined)[] = [];
    let damage: number | undefined;
    for (const row of ability.rows) {
      damage = int(row, "Damage") ?? damage;
      byAbilityLevel.push(damage && damage > 0 ? damage : undefined);
    }
    let abilityLevel = 1;
    return entry.rows.map((row) => {
      const level = Number(text(row.MainAbilityLevels)?.split(";")[0]);
      if (Number.isInteger(level) && level > 0) abilityLevel = level;
      return byAbilityLevel[abilityLevel - 1];
    });
  };

  for (const entry of tables.equipment.entries) {
    if (entryValue(entry, "Deprecated")) continue;
    const context = `equipment/${entry.name}`;
    const blacksmith = unlockBuilding("blacksmith");
    const oreCost = (row: CsvRow): Cost[] => {
      const resources = text(row.UpgradeResources)?.split(";") ?? [];
      const amounts = text(row.UpgradeCosts)?.split(";") ?? [];
      if (resources.length !== amounts.length) {
        throw new PipelineError(context, "UpgradeResources and UpgradeCosts differ in length");
      }
      return resources.flatMap((name, i) => cost(Number(amounts[i]), name.trim(), context));
    };
    const levels = research(context, entry, oreCost, (row) => ({
      building: blacksmith,
      level: int(row, "RequiredBlacksmithLevel"),
    }));
    if (levels) {
      const strikes = strikeDamage(entry);
      for (const [i, level] of levels.entries()) {
        const damage = strikes[i];
        if (damage) level.strikeDamage = damage;
      }
      // The hero that wears it, by its row name in heroes.csv ("Barbarian King;").
      const heroName = text(entryValue(entry, "AllowedCharacters"))?.split(";")[0]?.trim();
      const heroEntry = heroName
        ? tables.heroes.entries.find((hero) => hero.name === heroName)
        : undefined;
      if (heroName && !heroEntry) warnings.push(`${context}: unknown hero "${heroName}"`);
      const rarity = text(entryValue(entry, "Rarity"))?.toLowerCase();
      push(entry, ID_BASE.equipment, "equipment", "home", levels, {
        ...(heroEntry ? { hero: globalIdOf(ID_BASE.heroes, heroEntry, "heroes") } : {}),
        ...(rarity === "common" || rarity === "epic" || rarity === "legendary" ? { rarity } : {}),
      });
    }
  }

  // Guardians name an upgrade track in `logic/upgrade_data.csv` (`UpgradeData`), shared between
  // some of them. Like research, row N of the track is what going from level N to N + 1 takes.
  const tracks = new Map(tables.upgradeData.entries.map((entry) => [entry.name, entry]));
  for (const entry of tables.guardians.entries) {
    if (entryValue(entry, "Deprecated")) continue;
    const context = `guardians/${entry.name}`;
    const trackName = text(entryValue(entry, "UpgradeData"));
    const track = trackName === undefined ? undefined : tracks.get(trackName);
    if (!track) {
      warnings.push(`${context}: unknown upgrade data "${trackName}", skipped`);
      continue;
    }
    let resourceName = entryValue(track, "UpgradeResource");
    const steps = track.rows.map((row) => {
      resourceName = row.UpgradeResource ?? resourceName;
      const [d = 0, h = 0, m = 0, s = 0] = ["Days", "Hours", "Minutes", "Seconds"].map(
        (unit) => int(row, `UpgradeTime${unit}`) ?? 0,
      );
      return {
        cost: cost(int(row, "UpgradeCost"), resourceName, context),
        durationSeconds: d * 86_400 + h * 3_600 + m * 60 + s,
        hall: int(row, "RequiredTownHallLevel"),
      };
    });
    // Nothing states the hall that unlocks a guardian: it is taken to be the one its first
    // upgrade needs.
    const unlockHall = steps[0]?.hall;
    if (unlockHall === undefined) {
      warnings.push(`${context}: no hall requirement for level 1, skipped`);
      continue;
    }
    if (steps.length < entry.rows.length - 1) {
      warnings.push(
        `${context}: ${entry.rows.length} levels but ${steps.length} upgrades; ` +
          `kept levels 1-${steps.length + 1}`,
      );
    }
    const levels: UpgradeLevel[] = [];
    let hall = unlockHall;
    for (let i = 0; i < Math.min(entry.rows.length, steps.length + 1); i++) {
      const step = steps[i - 1];
      hall = Math.max(hall, step?.hall ?? hall);
      levels.push({
        level: i + 1,
        cost: step?.cost ?? [],
        durationSeconds: step?.durationSeconds ?? 0,
        hallLevel: hall,
      });
    }
    push(entry, ID_BASE.guardians, "guardian", "home", levels);
  }

  // An entry that repeats another of the same kind under the same name is a copy (such as an
  // unused prototype reusing a real unit's text). The first in the file is the real one.
  const seen = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i] as Upgradable;
    const id = `${item.kind}/${item.village}/${item.name}`;
    if (!seen.has(id)) {
      seen.add(id);
      continue;
    }
    warnings.push(`${item.kind} ${item.name} (id ${item.id}): repeats an earlier entry, skipped`);
    items.splice(i--, 1);
  }

  // Keys must be unique. Some names are shared across kinds (the Battle Machine is both a hero and
  // the building it lives in): qualify those with their kind, and fail if that still clashes.
  const byKey = new Map<string, Upgradable[]>();
  for (const item of items) byKey.set(item.key, [...(byKey.get(item.key) ?? []), item]);
  for (const [key, clashing] of byKey) {
    if (clashing.length === 1) continue;
    for (const item of clashing) item.key = `${key}-${item.kind}`;
  }
  const keys = new Set<string>();
  for (const item of items) {
    if (keys.has(item.key)) throw new PipelineError("keys", `duplicate key "${item.key}"`);
    keys.add(item.key);
  }
  const ids = new Set<number>();
  for (const item of items) {
    if (ids.has(item.id)) throw new PipelineError("ids", `duplicate id ${item.id} (${item.key})`);
    ids.add(item.id);
  }

  // Super troops, paired with the troop each is a boost of.
  const troopsByEntry = new Map(
    tables.characters.entries.map((entry) => [
      entry.name,
      globalIdOf(ID_BASE.characters, entry, "characters"),
    ]),
  );
  const itemIds = new Set(items.map((item) => item.id));
  const superList: SuperTroop[] = [];
  for (const licence of tables.superLicences.entries) {
    const context = `super_licences/${licence.name}`;
    const replacement = superEntries.get(text(entryValue(licence, "Replacement")) ?? "");
    const original = troopsByEntry.get(text(entryValue(licence, "Original")) ?? "");
    const minOriginalLevel = int(licence.rows[0], "MinOriginalLevel");
    const housingSpace = replacement && int(replacement.rows[0], "HousingSpace");
    if (!replacement || !original || !itemIds.has(original) || !minOriginalLevel || !housingSpace) {
      warnings.push(`${context}: unknown troop or missing level or housing, skipped`);
      continue;
    }
    const { tid, name } = nameOf(replacement);
    const icon = iconOf(replacement);
    let key = slug(name);
    if (keys.has(key)) key = `${key}-super`;
    if (keys.has(key)) throw new PipelineError("keys", `duplicate key "${key}"`);
    keys.add(key);
    superList.push({
      id: globalIdOf(ID_BASE.characters, replacement, "characters"),
      key,
      name,
      ...(tid ? { tid } : {}),
      ...(icon ? { icon } : {}),
      housingSpace,
      original,
      minOriginalLevel,
    });
  }

  // Seasonal troops and spells: on for an event, with a level set by the Town Hall. Copies under
  // a name already taken (a regular troop's, or an earlier seasonal one's, such as the defensive
  // copy of a troop) and placeholders the game can't train (DisableProduction) are left out.
  const seasonalTroops: SeasonalTroop[] = [];
  const takenNames = new Set(
    items.filter((item) => item.village === "home").map((item) => `${item.kind}/${item.name}`),
  );
  for (const [table, kind, base, file] of [
    [tables.characters, "troop", ID_BASE.characters, "characters"],
    [tables.spells, "spell", ID_BASE.spells, "spells"],
  ] as const) {
    for (const entry of table.entries) {
      if (villageOf(entry) !== "home" || !entryValue(entry, "EnabledByCalendar")) continue;
      if (entryValue(entry, "DisableProduction")) continue;
      const context = `${file}/${entry.name}`;
      const { tid, name } = nameOf(entry);
      if (takenNames.has(`${kind}/${name}`)) continue;
      takenNames.add(`${kind}/${name}`);
      const housingSpace = int(entry.rows[0], "HousingSpace");
      const unlock = int(entry.rows[0], "UnlockByTH") ?? 1;
      let previous = unlock;
      const hallLevels: number[] = [];
      for (const row of entry.rows) {
        const hall = Math.max(previous, int(row, "UpgradeLevelByTH") ?? previous);
        if (hall > maxHall) break;
        hallLevels.push(hall);
        previous = hall;
      }
      if (!housingSpace || hallLevels.length === 0) {
        warnings.push(`${context}: no housing or no level a Town Hall reaches, skipped`);
        continue;
      }
      const icon = iconOf(entry);
      if (icon === null) warnings.push(`${context}: unreadable icon reference`);
      let key = slug(name);
      if (keys.has(key)) key = `${key}-seasonal`;
      if (keys.has(key)) throw new PipelineError("keys", `duplicate key "${key}"`);
      keys.add(key);
      seasonalTroops.push({
        id: globalIdOf(base, entry, file),
        key,
        name,
        ...(tid ? { tid } : {}),
        kind,
        ...(icon ? { icon } : {}),
        housingSpace,
        hallLevels,
      });
    }
  }

  readSupercharges(tables.miniLevels, buildingsByName, items, resource, maxHall, warnings);
  readMerges(tables.buildings, buildingsByName, items, warnings);

  const bundle = GameDataBundle.parse({
    fingerprint: input.fingerprint,
    ...(input.gameVersion ? { gameVersion: input.gameVersion } : {}),
    ...(input.appVersion ? { appVersion: input.appVersion } : {}),
    extractedAt: input.extractedAt,
    items,
    boosts: readBoosts(tables.globals),
    resourceIcons: readResourceIcons(tables.resources, warnings),
    superTroops,
    superTroopBoosts: readSuperTroopBoosts(tables.globals, superList),
    seasonalTroops,
    loot: readLoot(tables.townHallLevels, tables.globals),
    builderBaseStages: readBuilderBaseStages(tables, items, warnings),
    warOre: readWarOre(tables.townHallLevels, tables.globals),
    helpers: readHelpers(tables.helpers, tables.globals, texts),
    clockTower: readClockTower(tables.globals),
    gemPrices: readGemPrices(tables.globals),
    ...(input.capital ? { capital: readCapital(input.capital, texts, warnings) } : {}),
  });
  return { bundle, warnings };
}

/**
 * The Builder Base's stages, from `logic/bb_stages.csv`: one entry per stage, one row per Builder
 * Hall level. `Defenses` and `Traps` cap how many the stage holds; every other column is a building,
 * by its row name in `logic/buildings.csv`. A blank cell repeats the row above.
 */
export function readBuilderBaseStages(
  tables: Pick<Tables, "builderBaseStages" | "buildings">,
  items: readonly Upgradable[],
  warnings: string[],
): BuilderBaseStages {
  const table = tables.builderBaseStages;
  const ids = new Set(items.map((item) => item.id));
  const buildingIds = new Map<string, number>();
  const defenses: number[] = [];
  for (const entry of tables.buildings.entries) {
    const id = globalIdOf(ID_BASE.buildings, entry, "buildings");
    if (!ids.has(id) || villageOf(entry) !== "builderBase") continue;
    buildingIds.set(entry.name, id);
    if (text(entryValue(entry, "BuildingClass")) === "Defense") defenses.push(id);
  }
  const columns = table.columns.filter(
    (column) =>
      !["Name", "BuilderHallLevel", "DefaultScenery", "Defenses", "Traps"].includes(column),
  );
  for (const column of columns) {
    if (!buildingIds.has(column)) warnings.push(`bb_stages: unknown building "${column}", skipped`);
  }
  const stages = table.entries.map((entry) => {
    const stage = Number(entry.name);
    if (!Number.isInteger(stage) || stage < 1) {
      throw new PipelineError(`bb_stages/${entry.name}`, "stage names must be numbers");
    }
    const previous: Partial<Record<string, number>> = {};
    const limits = entry.rows.map((row, i): StageLimits => {
      const number = (column: string) => {
        const value = int(row, column) ?? previous[column];
        if (value !== undefined) previous[column] = value;
        return value;
      };
      const hall = number("BuilderHallLevel");
      const defenseCap = number("Defenses");
      const trapCap = number("Traps");
      if (!hall || defenseCap === undefined || trapCap === undefined) {
        throw new PipelineError(
          `bb_stages/${entry.name}/${i + 1}`,
          "missing hall, defenses or traps",
        );
      }
      return {
        hall,
        defenses: defenseCap,
        traps: trapCap,
        buildings: columns.flatMap((column) => {
          const id = buildingIds.get(column);
          return id === undefined ? [] : [{ id, count: number(column) ?? 0 }];
        }),
      };
    });
    return { stage, limits };
  });
  return { defenses, stages };
}

/** The icon of each resource the bundle uses, from `IconSWF` and `IconExportName`. */
export function readResourceIcons(
  table: CsvTable,
  warnings: string[],
): Partial<Record<Resource, ArtRef>> {
  const icons: Partial<Record<Resource, ArtRef>> = {};
  for (const entry of table.entries) {
    const resource = RESOURCES[entry.name];
    if (!resource) continue;
    const ref = ArtRef.safeParse({
      file: text(entryValue(entry, "IconSWF")),
      name: text(entryValue(entry, "IconExportName")),
    });
    if (ref.success) icons[resource] = ref.data;
    else warnings.push(`resources/${entry.name}: unreadable icon reference, skipped`);
  }
  return icons;
}

/** Multiplayer loot rules, from `logic/townhall_levels.csv` and `logic/globals.csv`. */
export function readLoot(halls: CsvTable, globals: CsvTable): LootRules {
  // A blank cell repeats the hall below, as building counts do.
  let previous: Partial<Record<string, number>> = {};
  const byHall = halls.entries.map((entry, i): HallLoot => {
    const number = (column: string) => {
      const value = int(entry.rows[0], column) ?? previous[column];
      if (value === undefined) {
        throw new PipelineError(`townhall_levels/${i + 1}`, `missing ${column}`);
      }
      previous = { ...previous, [column]: value };
      return value;
    };
    return {
      storagePercent: number("ResourceStorageLootPercentage"),
      storageCap: number("ResourceStorageLootCap"),
      darkStoragePercent: number("DarkElixirStorageLootPercentage"),
      darkStorageCap: number("DarkElixirStorageLootCap"),
      warCap: number("WarPrizeResourceCap"),
      darkWarCap: number("WarPrizeDarkElixirCap"),
    };
  });
  const global = (name: string) => {
    const entry = globals.entries.find((e) => e.name === name);
    if (!entry) throw new PipelineError("globals", `missing ${name}`);
    return entry;
  };
  const number = (name: string) => {
    const value = entryValue(global(name), "NumberValue");
    if (typeof value !== "number") throw new PipelineError("globals", `missing ${name}`);
    return value;
  };
  // One value per Town Hall difference, from the attacker four levels below the defender to four
  // above (a bonus for attacking up, a penalty for attacking down).
  const percent = global("LOOT_MULTIPLIER_BY_TH_DIFF").rows.map((row) => int(row, "NumberArray"));
  if (!percent.length || percent.length % 2 === 0 || percent.some((p) => p === undefined)) {
    throw new PipelineError("globals", "LOOT_MULTIPLIER_BY_TH_DIFF needs an odd number of values");
  }
  return {
    byHall,
    collectorPercent: number("RESOURCE_PRODUCTION_LOOT_PERCENTAGE"),
    darkCollectorPercent: number("RESOURCE_PRODUCTION_LOOT_PERCENTAGE_DARK_ELIXIR"),
    hallDifference: { offset: (percent.length - 1) / 2, percent: percent as number[] },
  };
}

/**
 * The ore one clan war pays a player, by Town Hall (`WarPrize*OreCap` in `townhall_levels.csv`, a
 * blank cell repeating the hall below), and the share of it paid by the war's result
 * (`ALLIANCE_WAR_ORE_LOOT_BONUS_PERCENT_*` in `globals.csv`).
 */
export function readWarOre(halls: CsvTable, globals: CsvTable): WarOre {
  const columns = {
    shinyOre: "WarPrizeCommonOreCap",
    glowyOre: "WarPrizeRareOreCap",
    starryOre: "WarPrizeEpicOreCap",
  } as const;
  let previous = { shinyOre: 0, glowyOre: 0, starryOre: 0 };
  const byHall = halls.entries.map((entry) => {
    const ore = { ...previous };
    for (const [resource, column] of Object.entries(columns)) {
      ore[resource as keyof typeof columns] =
        int(entry.rows[0], column) ?? previous[resource as keyof typeof columns];
    }
    previous = ore;
    return ore;
  });
  const percent = (result: string) => {
    const name = `ALLIANCE_WAR_ORE_LOOT_BONUS_PERCENT_${result}`;
    const value = globals.entries.find((e) => e.name === name);
    const number = value && entryValue(value, "NumberValue");
    if (typeof number !== "number") throw new PipelineError("globals", `missing ${name}`);
    return number;
  };
  return { byHall, percent: { win: percent("WIN"), draw: percent("DRAW"), lose: percent("LOSE") } };
}

/** The super troops, with how many can be boosted at once and from which Town Hall. */
export function readSuperTroopBoosts(globals: CsvTable, troops: SuperTroop[]): SuperTroopBoosts {
  const number = (name: string) => {
    const entry = globals.entries.find((e) => e.name === name);
    const value = entry && entryValue(entry, "NumberValue");
    if (typeof value !== "number") throw new PipelineError("globals", `missing ${name}`);
    return value;
  };
  return {
    minHallLevel: number("MIN_TH_LEVEL_FOR_SUPER_LICENCES"),
    maxActive: number("MAX_ACTIVE_SUPER_LICENCES"),
    troops,
  };
}

/** Potion strengths, from the `BOOSTER_*` rows of `logic/globals.csv`. */
export function readBoosts(table: CsvTable): Boosts {
  const values = new Map(
    table.entries.map((entry) => [entry.name, entryValue(entry, "NumberValue")]),
  );
  const number = (name: string) => {
    const value = values.get(name);
    if (typeof value !== "number") throw new PipelineError("globals", `missing ${name}`);
    return value;
  };
  const boost = (prefix: string) => ({
    factor: number(`${prefix}_SPEEDUP`),
    durationSeconds: number(`${prefix}_DURATION`),
  });
  return {
    builders: boost("BOOSTER_BUILDERS"),
    laboratory: boost("BOOSTER_LABORATORY"),
    petHouse: boost("BOOSTER_PET_SHOP"),
  };
}

/**
 * Supercharges, from `logic/mini_levels.csv`: one entry per building (`TargetBuilding`, by its row
 * name in `logic/buildings.csv`), one row per supercharge. The Town Hall and resource are stated
 * on the first row; blank cells below repeat them. A Town Hall above the last real one (such as
 * 100) means the supercharges aren't in the game yet: they are skipped, with a warning.
 */
export function readSupercharges(
  table: CsvTable,
  buildingsByName: ReadonlyMap<string, CsvEntry>,
  items: Upgradable[],
  resource: (name: Cell | undefined, context: string) => Resource,
  maxHall: number,
  warnings: string[],
): void {
  for (const entry of table.entries) {
    const context = `miniLevels/${entry.name}`;
    const target = text(entryValue(entry, "TargetBuilding"));
    const building = target === undefined ? undefined : buildingsByName.get(target);
    const item =
      building &&
      items.find(
        (i) => i.village === "home" && i.id === globalIdOf(ID_BASE.buildings, building, "building"),
      );
    if (!item) {
      warnings.push(`${context}: no building "${target}", skipped`);
      continue;
    }
    let hall: number | undefined;
    let resourceName: Cell | undefined;
    const levels = entry.rows.map((row, i): UpgradeLevel => {
      hall = int(row, "RequiredTownHallLevel") ?? hall;
      resourceName = row.BuildResource ?? resourceName;
      const level = int(row, "Level") ?? i + 1;
      if (level !== i + 1)
        throw new PipelineError(context, `row ${i + 1} says it is level ${level}`);
      const amount = int(row, "BuildCost");
      return {
        level,
        hallLevel: hall ?? 0,
        durationSeconds: durationOf(row),
        cost: amount ? [{ resource: resource(resourceName, context), amount }] : [],
      };
    });
    if (hall === undefined || hall < 1)
      throw new PipelineError(context, "no RequiredTownHallLevel");
    if (levels.some((l) => l.hallLevel > maxHall)) {
      warnings.push(`${context}: needs hall ${hall}, skipped`);
      continue;
    }
    item.supercharges = levels;
  }
}

/**
 * Merges, from the `MergeRequirement` column of `logic/buildings.csv`: on the row of the level a
 * merge makes, `;`-separated `Name:level:geared` entries name the buildings it takes (by row name;
 * the last field says whether they must be geared up, which isn't kept). They are recorded on
 * that level as `merges`, counting repeats.
 */
export function readMerges(
  table: CsvTable,
  buildingsByName: ReadonlyMap<string, CsvEntry>,
  items: Upgradable[],
  warnings: string[],
): void {
  const homeBuilding = (entry: CsvEntry) =>
    items.find(
      (i) => i.village === "home" && i.id === globalIdOf(ID_BASE.buildings, entry, "building"),
    );
  for (const entry of table.entries) {
    entry.rows.forEach((row, i) => {
      const requirement = text(row.MergeRequirement);
      if (requirement === undefined) return;
      const context = `buildings/${entry.name}`;
      const level = homeBuilding(entry)?.levels.find((l) => l.level === i + 1);
      if (!level) return; // a level (or building) left out of the bundle
      const merges = new Map<string, { id: number; level: number; count: number }>();
      for (const part of requirement.split(";")) {
        const [name = "", levelText = ""] = part.split(":");
        const source = buildingsByName.get(name);
        const item = source && homeBuilding(source);
        const needs = Number(levelText);
        if (!item || !Number.isInteger(needs) || needs < 1) {
          warnings.push(`${context}: level ${i + 1} merges unknown "${part}", skipped`);
          continue;
        }
        const key = `${item.id}:${needs}`;
        const seen = merges.get(key);
        if (seen) seen.count += 1;
        else merges.set(key, { id: item.id, level: needs, count: 1 });
      }
      if (merges.size) level.merges = [...merges.values()];
    });
  }
}

/** Seconds in each unit the speed-up rows are named by (`SPEED_UP_DIAMOND_COST_24_HOURS`). */
const TIME_UNITS: Record<string, number> = { MIN: 60, HOUR: 3_600, DAY: 86_400, WEEK: 604_800 };

/** The resources each resource price row is for, by the row's name before `DIAMOND_COST`. */
const RESOURCE_PRICES: Record<string, Resource[]> = {
  RESOURCE: ["gold", "elixir"],
  VILLAGE2_RESOURCE: ["builderGold", "builderElixir"],
  DARK_ELIXIR: ["darkElixir"],
  COMMON_ORE: ["shinyOre"],
  RARE_ORE: ["glowyOre"],
  EPIC_ORE: ["starryOre"],
};

/**
 * Gem prices, from `logic/globals.csv`. Finishing early: `SPEED_UP_DIAMOND_COST_<n>_<unit>` rows
 * (`VILLAGE2_` ones for the Builder Base). Resources: `<resource>_DIAMOND_COST_<amount>` rows, or
 * a bare `<resource>_DIAMOND_COST` price for one.
 */
export function readGemPrices(table: CsvTable): GemPrices {
  const time: Partial<Record<Village, GemScale>> = {};
  const resources: Partial<Record<Resource, GemScale>> = {};
  const add = (scale: GemScale, at: number, gems: unknown) => {
    if (typeof gems === "number" && gems > 0 && at > 0) scale.push({ at, gems });
  };
  for (const entry of table.entries) {
    const gems = entryValue(entry, "NumberValue");
    const speedUp = /^(VILLAGE2_)?SPEED_UP_DIAMOND_COST_(\d+)_([A-Z]+?)S?$/.exec(entry.name);
    if (speedUp) {
      const seconds = TIME_UNITS[speedUp[3] ?? ""];
      if (seconds === undefined) continue;
      const village: Village = speedUp[1] ? "builderBase" : "home";
      time[village] ??= [];
      add(time[village], Number(speedUp[2]) * seconds, gems);
      continue;
    }
    const price = /^([A-Z0-9_]+?)_DIAMOND_COST(?:_(\d+))?$/.exec(entry.name);
    for (const resource of (price && RESOURCE_PRICES[price[1] ?? ""]) || []) {
      resources[resource] ??= [];
      add(resources[resource], Number(price?.[2] ?? 1), gems);
    }
  }
  const sorted = (scale: GemScale) => scale.toSorted((a, b) => a.at - b.at);
  if (!time.home?.length) throw new PipelineError("globals", "missing SPEED_UP_DIAMOND_COST rows");
  return GemPrices.parse({
    time: { home: sorted(time.home), builderBase: sorted(time.builderBase ?? time.home) },
    resources: Object.fromEntries(
      Object.entries(resources).map(([resource, scale]) => [resource, sorted(scale)]),
    ),
  });
}

/** The Clock Tower's boost and potion, from `logic/globals.csv`. */
export function readClockTower(table: CsvTable): ClockTower {
  const number = (name: string) => {
    const entry = table.entries.find((e) => e.name === name);
    const value = entry && entryValue(entry, "NumberValue");
    if (typeof value !== "number") throw new PipelineError("globals", `missing ${name}`);
    return value;
  };
  // One row per Clock Tower level, in the NumberArray column.
  const minutes = table.entries
    .find((e) => e.name === "CLOCK_TOWER_BOOST_MINS")
    ?.rows.map((row) => row.NumberArray);
  if (!minutes?.length || !minutes.every((m) => typeof m === "number" && m > 0)) {
    throw new PipelineError("globals", "missing CLOCK_TOWER_BOOST_MINS");
  }
  return {
    factor: number("CLOCK_TOWER_BOOST_MULTIPLIER"),
    durationSecondsByLevel: (minutes as number[]).map((m) => m * 60),
    cooldownSeconds: number("CLOCK_TOWER_BOOST_COOLDOWN_MINS") * 60,
    potionSeconds: number("BOOSTER_CLOCKTOWER_DURATION"),
  };
}

/** What each kind of helper (`Type`) speeds up. Other kinds, such as the Alchemist, are left out. */
const HELPER_TYPES: Readonly<Record<string, Helper["helps"]>> = {
  BUILDER: "builder",
  RESEARCHER: "laboratory",
};

/**
 * The helpers that speed up builders and research, from `logic/villager_apprentices.csv`: per
 * level, the Town Hall it needs, how long it works (`BoostTimeSeconds`) and how much faster
 * (`BoostMultiplier`). They rest `VILLAGERS_COOLDOWN_TIME` (globals) after each stint.
 */
export function readHelpers(
  table: CsvTable,
  globals: CsvTable,
  texts: ReadonlyMap<string, string>,
): Helper[] {
  const cooldown = globals.entries.find((e) => e.name === "VILLAGERS_COOLDOWN_TIME");
  const cooldownSeconds = cooldown && entryValue(cooldown, "NumberValue");
  if (typeof cooldownSeconds !== "number") {
    throw new PipelineError("globals", "missing VILLAGERS_COOLDOWN_TIME");
  }
  const helpers: Helper[] = [];
  for (const entry of table.entries) {
    const helps = HELPER_TYPES[String(entryValue(entry, "Type"))];
    if (!helps) continue;
    const context = `villager_apprentices/${entry.name}`;
    let workSeconds: number | undefined;
    const levels = entry.rows.map((row, i) => {
      workSeconds = int(row, "BoostTimeSeconds") ?? workSeconds;
      const hallLevel = int(row, "RequiredTownHallLevel");
      const multiplier = int(row, "BoostMultiplier");
      if (!workSeconds || !hallLevel || !multiplier) {
        throw new PipelineError(context, `level ${i + 1} is missing its hall, time or multiplier`);
      }
      return { level: i + 1, hallLevel, workSeconds, multiplier };
    });
    const tid = text(entryValue(entry, "TID"));
    helpers.push({
      id: globalIdOf(ID_BASE.helpers, entry, "villager_apprentices"),
      name: (tid && texts.get(tid)) || entry.name,
      ...(tid ? { tid } : {}),
      helps,
      cooldownSeconds,
      levels,
    });
  }
  return helpers;
}

/** English names by text id, from `localization/texts.csv`. */
export function readTexts(table: CsvTable): Map<string, string> {
  const texts = new Map<string, string>();
  for (const entry of table.entries) {
    const english = entryValue(entry, "EN");
    if (english !== undefined) texts.set(entry.name, String(english));
  }
  return texts;
}

/** The parts of a district's starting layout the pipeline reads: what stands there at first. */
export const StartingLayout = z.looseObject({
  buildings: z.looseObject({ data: z.number().int() }).array(),
  /** Ruins: spots the clan repairs into buildings once the district hall is high enough. */
  compounds: z.looseObject({ data: z.number().int() }).array().default([]),
});
export type StartingLayout = z.infer<typeof StartingLayout>;

export interface CapitalInput {
  tables: Record<CapitalFile, CsvTable>;
  /** Starting layouts by the path the districts file gives. */
  layouts: ReadonlyMap<string, StartingLayout>;
}

const CAPITAL_ID_BASE = {
  buildings: 63_000_000,
  ruins: 62_000_000,
  districts: 70_000_000,
} as const;

/**
 * The Clan Capital's districts and its troops and spells, with the district hall level each of
 * their levels needs. A troop's level is its Barracks' level (`BarrackLevel`), a spell's its Spell
 * Factory's; a building's level needs the hall level in its `TownHallLevel` column. Which district
 * a Barracks stands in comes from the district's starting layout: either among its buildings, or
 * in a ruin there that the clan repairs once the hall reaches the ruin's `RequiredHallLevel`.
 */
export function readCapital(
  input: CapitalInput,
  texts: ReadonlyMap<string, string>,
  warnings: string[],
): ClanCapital {
  const { tables, layouts } = input;
  const named = (entry: CsvEntry) => {
    const tid = text(entryValue(entry, "TID"));
    return (tid && texts.get(tid)) || entry.name;
  };
  const buildingAt = (id: number) => tables.buildings.entries[id - CAPITAL_ID_BASE.buildings];
  const ruinAt = (id: number) => tables.ruins.entries[id - CAPITAL_ID_BASE.ruins];

  /** The Barracks and Spell Factories: the only buildings whose district matters here. */
  const army = new Set(
    [...tables.characters.entries, ...tables.spells.entries]
      .map((entry) => text(entryValue(entry, "ProductionBuilding")))
      .filter((name) => name !== undefined),
  );
  const districts: CapitalDistrict[] = [];
  /** Where each army building stands: its district and the hall level that first allows it. */
  const homes = new Map<string, { districtId: number; hallLevel: number }>();
  for (const entry of tables.districts.entries) {
    const context = `capital_districts/${entry.name}`;
    const path = text(entryValue(entry, "Json"));
    const layout = path ? layouts.get(path) : undefined;
    if (!layout) throw new PipelineError(context, `no starting layout ${path ?? "named"}`);
    const id = globalIdOf(CAPITAL_ID_BASE.districts, entry, "capital_districts");
    const standing = layout.buildings.map((b) => buildingAt(b.data));
    const hall = standing.find((b) => b && entryValue(b, "BuildingClass") === "Town Hall");
    if (!hall) throw new PipelineError(context, "its starting layout has no hall");
    const unlockedAt = int(entry.rows[0], "RequiredCapitalHallLevels");
    districts.push({
      id,
      key: slug(named(entry)),
      name: named(entry),
      hall: hall.name === "Capital Hall" ? "capitalHall" : "districtHall",
      maxHallLevel: hall.rows.length,
      ...(unlockedAt ? { unlockedAt } : {}),
    });
    const place = (name: string, hallLevel: number) => {
      if (!army.has(name)) return;
      const known = homes.get(name);
      if (known && known.districtId !== id) {
        warnings.push(`capital: ${name} stands in more than one district; kept the first`);
        return;
      }
      if (!known || hallLevel < known.hallLevel) homes.set(name, { districtId: id, hallLevel });
    };
    for (const building of standing) if (building) place(building.name, 1);
    for (const compound of layout.compounds) {
      const ruin = ruinAt(compound.data);
      if (!ruin) continue;
      const hallLevel = int(ruin.rows[0], "RequiredHallLevel") ?? 1;
      for (const row of ruin.rows) {
        const name = text(row.CapitalBuilding);
        if (name) place(name, hallLevel);
      }
    }
  }

  const buildingsByName = new Map(tables.buildings.entries.map((e) => [e.name, e]));
  const units: CapitalUnit[] = [];
  const read = (table: CsvTable, kind: CapitalUnit["kind"], file: string) => {
    const done = new Set<string>();
    for (const entry of table.entries) {
      const building = text(entryValue(entry, "ProductionBuilding"));
      // A building makes one unit; later entries for it are defensive or summoned variants.
      if (!building || done.has(building) || entryValue(entry, "Deprecated") === true) continue;
      done.add(building);
      const context = `${file}/${entry.name}`;
      const home = homes.get(building);
      const levels = buildingsByName.get(building)?.rows;
      if (!home || !levels) {
        warnings.push(`${context}: ${building} isn't in any district; skipped`);
        continue;
      }
      const hallLevels = entry.rows.map((row, i) => {
        const needs = int(row, "BarrackLevel") ?? int(row, "SpellForgeLevel") ?? i + 1;
        const hall = int(levels[needs - 1], "TownHallLevel");
        if (hall === undefined) {
          throw new PipelineError(context, `${building} has no level ${needs}`);
        }
        return Math.max(home.hallLevel, hall);
      });
      const name = named(entry);
      const iconFile = text(entryValue(entry, "IconSWF"));
      const iconName = text(entryValue(entry, "IconExportName"));
      const icon =
        iconFile && iconName ? ArtRef.safeParse({ file: iconFile, name: iconName }) : null;
      if (icon && !icon.success) warnings.push(`${context}: odd icon ${iconFile} ${iconName}`);
      units.push({
        key: `capital-${slug(name)}`,
        name,
        kind,
        ...(icon?.success ? { icon: icon.data } : {}),
        building,
        districtId: home.districtId,
        hallLevels,
      });
    }
  };
  read(tables.characters, "troop", "capital_characters");
  read(tables.spells, "spell", "capital_spells");
  return ClanCapital.parse({ districts, units });
}
