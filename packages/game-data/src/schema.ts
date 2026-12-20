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

export const Kind = z.enum(["building", "trap", "troop", "spell", "hero", "pet", "equipment"]);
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

/**
 * One level of an item. Every kind uses the same convention: `cost` and `durationSeconds` are what
 * it takes to reach this level from the one below, and `hallLevel` is the Town Hall (or Builder
 * Hall) needed to have it. Level 1 of a troop, spell, hero, pet or equipment is its unlock, so its
 * cost is empty.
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
  /** The item's icon in the game files (troops, spells, heroes, pets and equipment). */
  icon: ArtRef.optional(),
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
});
export type GameDataBundle = z.infer<typeof GameDataBundle>;
