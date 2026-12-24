import { z } from "zod";

export const Resource = z.enum([
  "gold",
  "elixir",
  "darkElixir",
  "gems",
  "builderGold",
  "builderElixir",
  "shinyOre",
  "glowyOre",
  "starryOre",
]);
export type Resource = z.infer<typeof Resource>;

export const Cost = z.object({ resource: Resource, amount: z.number().int().nonnegative() });
export type Cost = z.infer<typeof Cost>;

export const Village = z.enum(["home", "builderBase"]);
export type Village = z.infer<typeof Village>;

export const Kind = z.enum([
  "building",
  "trap",
  "troop",
  "spell",
  "hero",
  "pet",
  "equipment",
  "guardian",
]);
export type Kind = z.infer<typeof Kind>;

/** An export name in a `.sc` file, e.g. `icon_unit_barbarian`. */
const ExportName = z.string().regex(/^[A-Za-z0-9_]+$/);

/** Where the game keeps a piece of art: a movie clip exported from one of its `.sc` files. */
export const ArtRef = z.object({
  /** Path on the game's asset CDN, e.g. `sc/ui.sc`. */
  file: z.string().regex(/^sc\/[A-Za-z0-9_]+\.sc$/),
  /** Export name in that file, e.g. `icon_unit_barbarian`. */
  name: ExportName,
});
export type ArtRef = z.infer<typeof ArtRef>;

/** How a building or trap looks at one level: its art, drawn over the ground it stands on. */
export const LevelArt = ArtRef.extend({
  /** Export name of the ground drawn underneath, kept in `sc/building_bases.sc`. */
  base: ExportName.optional(),
});
export type LevelArt = z.infer<typeof LevelArt>;

/** How a defense attacks in one mode. Ranges are in tiles, measured from the building's centre. */
export const AttackMode = z.object({
  /** The game's name for the mode, such as "Ground & Air Targeting X-Bow" or "Giga Tesla". */
  name: z.string().min(1).optional(),
  range: z.number().positive(),
  /** Closer than this it can't hit (Mortar, Eagle Artillery). */
  minRange: z.number().positive().optional(),
  air: z.boolean(),
  ground: z.boolean(),
});
export type AttackMode = z.infer<typeof AttackMode>;

/** A building's attack: its usual mode, and the one a player can switch it to. */
export const Attack = AttackMode.extend({
  /** Defenses that face one way (the Air Sweeper): the width of the arc they reach, in degrees. */
  coneDegrees: z.number().positive().max(360).optional(),
  /** How far a player turns a one-way defense with each step, in degrees (45 gives 8 ways). */
  aimStepDegrees: z.number().int().positive().max(360).optional(),
  alternate: AttackMode.extend({
    /** The mode needs the building geared up, which only one of its kind can be. */
    gearUp: z.boolean().optional(),
  }).optional(),
});
export type Attack = z.infer<typeof Attack>;

/**
 * One level of an item. Every kind uses the same convention: `cost` and `durationSeconds` are what
 * it takes to reach this level from the one below, and `hallLevel` is the Town Hall (or Builder
 * Hall) needed to have it. The first level of a troop, spell, hero, pet, equipment or guardian is
 * its unlock, so its cost is empty. That is level 1, except for Builder Base troops unlocked later
 * and the Battle Copter, which start higher, as the game numbers them.
 */
export const UpgradeLevel = z.object({
  level: z.number().int().positive(),
  cost: Cost.array(),
  /** Walls can be paid for with either resource from a certain level: this is the other option. */
  alternativeCost: Cost.array().optional(),
  durationSeconds: z.number().int().nonnegative(),
  hallLevel: z.number().int().positive(),
  hitpoints: z.number().nonnegative().optional(),
  /** Damage per second; negative for healers (healing per second). */
  dps: z.number().optional(),
  /** Buildings and traps: the level's look in the game files. */
  art: LevelArt.optional(),
  /** Storages and the Town Hall: how much of each resource the building holds at this level. */
  storage: z.partialRecord(Resource, z.number().int().positive()).optional(),
  /**
   * Research, pets, equipment and heroes: the building level this level needs, such as the
   * Laboratory level for a troop upgrade (its `hallLevel` follows from it). `id` is the building's.
   */
  requires: z
    .object({ id: z.number().int().nonnegative(), level: z.number().int().positive() })
    .optional(),
  /**
   * Army buildings: room this level gives. `troops` is housing space (Army Camps, the Clan
   * Castle), `spells` spell housing (Spell Factories, the Clan Castle) and `siegeMachines` how many
   * siege machines it holds (the Workshop, the Clan Castle).
   */
  capacity: z
    .object({
      troops: z.number().int().positive().optional(),
      spells: z.number().int().positive().optional(),
      siegeMachines: z.number().int().positive().optional(),
    })
    .optional(),
  /**
   * Spells: what one cast does at this level. It strikes `hits` times; each hit deals `damage`
   * hitpoints, or `buildingPermil` thousandths of a building's maximum hitpoints (Earthquake).
   */
  spellDamage: z
    .object({
      hits: z.number().int().positive(),
      /** Negative for healing (Healing Spell). */
      damage: z.number().optional(),
      buildingPermil: z.number().positive().optional(),
    })
    .optional(),
  /**
   * Equipment whose ability fires a projectile at a building once, when the player taps (such as
   * Fireball or Giant Arrow): the hitpoints that hit takes off the building it lands on.
   */
  strikeDamage: z.number().int().positive().optional(),
  /** The Town Hall's own weapon at this level (Giga Tesla, Giga Inferno and so on). */
  attack: AttackMode.optional(),
  /**
   * Buildings this level is made by merging: `count` copies of building `id` at `level`, which
   * are gone once it's built. A merged building states them on its level 1 (two Archer Towers
   * make a Multi-Archer Tower); a Town Hall level can merge one into itself (the Eagle Artillery).
   */
  merges: z
    .object({
      id: z.number().int().nonnegative(),
      level: z.number().int().positive(),
      count: z.number().int().positive(),
    })
    .array()
    .optional(),
  /** Troops: the army housing space from this level on, when it isn't level 1's. */
  housingSpace: z.number().int().positive().optional(),
});
export type UpgradeLevel = z.infer<typeof UpgradeLevel>;

export const Upgradable = z.object({
  /** Global id, matching the `data` field of the in-game village export. */
  id: z.number().int().nonnegative(),
  /** Stable slug used in URLs and asset names, e.g. `cannon` or `cannon-bb`. */
  key: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: z.string().min(1),
  /** The game's text id for the name, e.g. `TID_BUILDING_CANNON`. */
  tid: z.string().optional(),
  kind: Kind,
  village: Village,
  /** Footprint in tiles, for buildings and traps. */
  size: z.number().int().positive().optional(),
  /** Maximum number allowed at each hall level; index 0 is hall level 1. */
  countByHall: z.number().int().nonnegative().array().optional(),
  /** The item's icon in the game files (troops, spells, heroes, pets, equipment and guardians). */
  icon: ArtRef.optional(),
  /** Troops and spells: the army housing space one takes up. */
  housingSpace: z.number().int().positive().optional(),
  /** Troops and spells: false for one that can't be given to a Clan Castle, such as a squad. */
  donatable: z.literal(false).optional(),
  /** Defenses: how they attack. */
  attack: Attack.optional(),
  /**
   * Builder Base buildings that stand in one stage of the village only, such as the Builder Hall
   * (stage 1) or O.T.T.O's Outpost (stage 2).
   */
  stage: z.number().int().positive().optional(),
  /**
   * Buildings: supercharges, the "mini levels" a building at the top level its Town Hall allows
   * can take on top of it, in order. A supercharge's `level` is its number (1, 2…) and its
   * `hallLevel` the Town Hall it needs. From `logic/mini_levels.csv`.
   */
  supercharges: UpgradeLevel.array().optional(),
  /** Equipment: the id of the hero that wears it. */
  hero: z.number().int().nonnegative().optional(),
  /** Equipment: how rare it is, which sets how far it upgrades. */
  rarity: z.enum(["common", "epic", "legendary"]).optional(),
  levels: UpgradeLevel.array().min(1),
});
export type Upgradable = z.infer<typeof Upgradable>;

/** A magic item that speeds a worker up: `factor` times as fast for `durationSeconds`. */
export const Boost = z.object({
  factor: z.number().gt(1),
  durationSeconds: z.number().int().positive(),
});
export type Boost = z.infer<typeof Boost>;

/** One potion of each kind, from the game's globals. */
export const Boosts = z.object({
  /** Builder Potion: every builder. */
  builders: Boost,
  /** Research Potion: the Laboratory. */
  laboratory: Boost,
  /** Pet Potion: the Pet House. */
  petHouse: Boost,
});
export type Boosts = z.infer<typeof Boosts>;

/**
 * The Builder Base's Clock Tower: its free boost runs the village's builders and Star Laboratory
 * `factor` times as fast for a while that grows with its level, then it rests `cooldownSeconds`.
 * A Clock Tower Potion gives the same speed for `potionSeconds`. From the `CLOCK_TOWER_*` and
 * `BOOSTER_CLOCKTOWER_*` rows of `logic/globals.csv`.
 */
export const ClockTower = z.object({
  factor: z.number().gt(1),
  /** How long a boost lasts at each Clock Tower level; index 0 is level 1. */
  durationSecondsByLevel: z.number().int().positive().array().min(1),
  cooldownSeconds: z.number().int().nonnegative(),
  potionSeconds: z.number().int().positive(),
});
export type ClockTower = z.infer<typeof ClockTower>;

/**
 * A gem price scale: the gems for each stated amount (seconds of time, or of a resource). Amounts
 * in between are priced along the line between the two around them; past the last, along the
 * last stretch (or in proportion, with one point).
 */
export const GemScale = z
  .object({ at: z.number().positive(), gems: z.number().int().positive() })
  .array()
  .min(1);
export type GemScale = z.infer<typeof GemScale>;

/**
 * What gems buy, from the `*_DIAMOND_COST_*` rows of `logic/globals.csv`: finishing an upgrade
 * early in each village, by the seconds left, and resources, by the amount.
 */
export const GemPrices = z.object({
  time: z.record(Village, GemScale),
  resources: z.partialRecord(Resource, GemScale),
});
export type GemPrices = z.infer<typeof GemPrices>;

/** What an attack can loot from a village at one Town Hall level. */
export const HallLoot = z.object({
  /** Percent of the gold and elixir in storages (the Town Hall included) that can be stolen. */
  storagePercent: z.number().nonnegative(),
  /** The most gold, and the most elixir, that storages give up in one attack. */
  storageCap: z.number().int().nonnegative(),
  darkStoragePercent: z.number().nonnegative(),
  darkStorageCap: z.number().int().nonnegative(),
  /**
   * The most gold, the most elixir and the most dark elixir attacking a base of this Town Hall pays
   * in a clan war; absent from bundles made before it was extracted.
   */
  warCap: z.number().int().nonnegative().optional(),
  darkWarCap: z.number().int().nonnegative().optional(),
});
export type HallLoot = z.infer<typeof HallLoot>;

/** Multiplayer loot rules, from `logic/townhall_levels.csv` and `logic/globals.csv`. */
export const LootRules = z.object({
  /** Index 0 is Town Hall 1. */
  byHall: HallLoot.array().min(1),
  /** Percent of what sits in gold mines and elixir collectors that can be stolen. */
  collectorPercent: z.number().nonnegative(),
  /** Percent of what sits in dark elixir drills that can be stolen. */
  darkCollectorPercent: z.number().nonnegative(),
  /**
   * Percent of the loot an attacker gets, by the attacker's Town Hall level minus the defender's.
   * Index `i` is a difference of `i - offset`; differences beyond either end use the end value.
   */
  hallDifference: z.object({
    offset: z.number().int().nonnegative(),
    percent: z.number().nonnegative().array().min(1),
  }),
});
export type LootRules = z.infer<typeof LootRules>;

/** A super troop: a troop boosted for a few days, which then takes the place of its original. */
export const SuperTroop = z.object({
  /** Global id, from the troop's row in `logic/characters.csv` like any troop's. */
  id: z.number().int().positive(),
  key: z.string().min(1),
  name: z.string().min(1),
  tid: z.string().optional(),
  icon: ArtRef.optional(),
  housingSpace: z.number().int().positive(),
  /** Id of the troop it is a boost of. */
  original: z.number().int().positive(),
  /** The original's level needed to boost it; the super troop then has the original's level. */
  minOriginalLevel: z.number().int().positive(),
});
export type SuperTroop = z.infer<typeof SuperTroop>;

/** Super troops and the rules for boosting them, from `logic/super_licences.csv` and globals. */
export const SuperTroopBoosts = z.object({
  /** The lowest Town Hall that can boost super troops. */
  minHallLevel: z.number().int().positive(),
  /** How many super troops can be boosted at once. */
  maxActive: z.number().int().positive(),
  troops: SuperTroop.array(),
});
export type SuperTroopBoosts = z.infer<typeof SuperTroopBoosts>;

/**
 * A seasonal troop or spell: one the game turns on for an event (`EnabledByCalendar`), from
 * `logic/characters.csv` or `logic/spells.csv`. It isn't researched: its level follows the Town Hall.
 */
export const SeasonalTroop = z.object({
  /** Global id, from its row like any troop's or spell's. */
  id: z.number().int().positive(),
  key: z.string().min(1),
  name: z.string().min(1),
  tid: z.string().optional(),
  kind: z.enum(["troop", "spell"]),
  icon: ArtRef.optional(),
  housingSpace: z.number().int().positive(),
  /**
   * Index 0 is level 1: the Town Hall level that gets it (the first one is the lowest that can use
   * it at all). A Town Hall uses the highest level it reaches.
   */
  hallLevels: z
    .number()
    .int()
    .positive()
    .array()
    .min(1)
    .refine((halls) => halls.every((hall, i) => i === 0 || hall >= (halls[i - 1] as number)), {
      message: "hall levels never go down",
    }),
});
export type SeasonalTroop = z.infer<typeof SeasonalTroop>;

/** The ore clan wars pay, from `logic/townhall_levels.csv` and `logic/globals.csv`. */
export const WarOre = z.object({
  /** Index 0 is Town Hall 1: the most of each ore one war pays a player of that Town Hall. */
  byHall: z
    .object({
      shinyOre: z.number().int().nonnegative(),
      glowyOre: z.number().int().nonnegative(),
      starryOre: z.number().int().nonnegative(),
    })
    .array()
    .min(1),
  /** Percent of that paid when the clan wins, draws or loses the war. */
  percent: z.object({
    win: z.number().nonnegative(),
    draw: z.number().nonnegative(),
    lose: z.number().nonnegative(),
  }),
});
export type WarOre = z.infer<typeof WarOre>;

/** What one stage of the Builder Base can hold from a Builder Hall level on. */
export const StageLimits = z.object({
  /** The Builder Hall level these limits start at; they hold until the next entry's. */
  hall: z.number().int().positive(),
  /** Most defenses the stage can hold, of the kinds in `BuilderBaseStages.defenses`. */
  defenses: z.number().int().nonnegative(),
  /** Most traps the stage can hold. */
  traps: z.number().int().nonnegative(),
  /** Most of each of these buildings (by id) the stage can hold. */
  buildings: z
    .object({ id: z.number().int().nonnegative(), count: z.number().int().nonnegative() })
    .array(),
});
export type StageLimits = z.infer<typeof StageLimits>;

/**
 * From a Builder Hall level on, the Builder Base is fought in stages, each a base of its own; the
 * village's buildings are shared out between them. From `logic/bb_stages.csv`.
 */
export const BuilderBaseStages = z.object({
  /** Ids of the buildings that count towards a stage's defenses. */
  defenses: z.number().int().nonnegative().array(),
  stages: z
    .object({ stage: z.number().int().positive(), limits: StageLimits.array().min(1) })
    .array()
    .min(1),
});
export type BuilderBaseStages = z.infer<typeof BuilderBaseStages>;

/**
 * A helper hired with gems: once a day it speeds up one builder's upgrade (the Builder's
 * Apprentice) or the Laboratory's research (the Lab Assistant) for a while. From
 * `logic/villager_apprentices.csv`.
 */
export const Helper = z.object({
  /** Global id, matching the `data` field of the export's `helpers` list. */
  id: z.number().int().nonnegative(),
  name: z.string().min(1),
  tid: z.string().optional(),
  /** What it speeds up. */
  helps: z.enum(["builder", "laboratory"]),
  /** How long it rests after working before it can work again, in seconds. */
  cooldownSeconds: z.number().int().positive(),
  levels: z
    .object({
      level: z.number().int().positive(),
      /** The Town Hall needed for this level. */
      hallLevel: z.number().int().positive(),
      /** How long one stint of work lasts, in seconds. */
      workSeconds: z.number().int().positive(),
      /**
       * Extra time it does per second of work: the upgrade runs `1 + multiplier` times as fast
       * while it helps, so a stint takes `multiplier × workSeconds` off the timer.
       */
      multiplier: z.number().positive(),
    })
    .array()
    .min(1),
});
export type Helper = z.infer<typeof Helper>;

/** A district of the Clan Capital. */
export const CapitalDistrict = z.object({
  /** The id the clan API gives the district (`clanCapital.districts[].id`). */
  id: z.number().int(),
  key: z.string().min(1),
  name: z.string().min(1),
  /** Capital Peak's hall is the Capital Hall; every other district has a District Hall. */
  hall: z.enum(["capitalHall", "districtHall"]),
  maxHallLevel: z.number().int().positive(),
  /** The Capital Hall level that opens the district; absent for Capital Peak. */
  unlockedAt: z.number().int().positive().optional(),
});
export type CapitalDistrict = z.infer<typeof CapitalDistrict>;

/**
 * A Clan Capital troop or spell. Its level is its Barracks' or Spell Factory's, and that building
 * stands in one district, which its hall caps.
 */
export const CapitalUnit = z.object({
  /** `capital-` and the name, apart from the home village's troops of the same name. */
  key: z.string().regex(/^capital-[a-z0-9-]+$/),
  name: z.string().min(1),
  kind: z.enum(["troop", "spell"]),
  /** Its icon in the game files, from `IconSWF` and `IconExportName`. */
  icon: ArtRef.optional(),
  /** The building that trains or brews it, by its name in the game files. */
  building: z.string().min(1),
  districtId: z.number().int(),
  /** The district hall level each unit level needs: `hallLevels[0]` for level 1, and so on. */
  hallLevels: z.number().int().positive().array().min(1),
});
export type CapitalUnit = z.infer<typeof CapitalUnit>;

export const ClanCapital = z.object({
  districts: CapitalDistrict.array().min(1),
  units: CapitalUnit.array().min(1),
});
export type ClanCapital = z.infer<typeof ClanCapital>;

export const GameDataBundle = z.object({
  /** Content fingerprint (sha) of the game files the bundle was extracted from. */
  fingerprint: z.string().min(1),
  /** Game version, when the fingerprint file states it. */
  gameVersion: z.string().optional(),
  /** The app version the content shipped with, when known (from the app package's name). */
  appVersion: z
    .string()
    .regex(/^\d+(\.\d+)*$/)
    .optional(),
  extractedAt: z.iso.datetime(),
  items: Upgradable.array(),
  /** Potion strengths; absent from bundles made before they were extracted. */
  boosts: Boosts.optional(),
  /** Each resource's icon in the game files, from `logic/resources.csv`. */
  resourceIcons: z.partialRecord(Resource, ArtRef).optional(),
  /** English names of the home village's super troops, which are boosts rather than upgrades. */
  superTroops: z.string().array().optional(),
  /** Super troops with their housing and originals; absent from bundles made before they were. */
  superTroopBoosts: SuperTroopBoosts.optional(),
  /** Event troops and spells, in file order. */
  seasonalTroops: SeasonalTroop.array().optional(),
  /** Multiplayer loot rules; absent from bundles made before they were extracted. */
  loot: LootRules.optional(),
  /** The Builder Base's stages; absent from bundles made before they were extracted. */
  builderBaseStages: BuilderBaseStages.optional(),
  /** The ore clan wars pay; absent from bundles made before it was extracted. */
  warOre: WarOre.optional(),
  /** Helpers that speed up builders or research; absent from bundles made before they were. */
  helpers: Helper.array().optional(),
  /** The Builder Base's Clock Tower boost; absent from bundles made before it was extracted. */
  clockTower: ClockTower.optional(),
  /** Gem prices for time and resources; absent from bundles made before they were extracted. */
  gemPrices: GemPrices.optional(),
  /** Clan Capital districts and army; absent from bundles made before they were extracted. */
  capital: ClanCapital.optional(),
});
export type GameDataBundle = z.infer<typeof GameDataBundle>;
