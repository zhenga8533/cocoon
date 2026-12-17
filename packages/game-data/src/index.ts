import { z } from "zod";

/**
 * Static game data: costs, times, sizes and unlock levels, one bundle per game version.
 *
 * The bundle is generated, never hand-edited: an extraction script turns the game's CSV files into
 * JSON that must pass these schemas (see docs/DATA-SOURCES.md). Until that pipeline lands, this
 * package holds only the schemas, so the rest of the app can be built against stable types.
 */

/** Supercell global ids are `class * 1_000_000 + row`; the class says which CSV the row is in. */
export const globalIdClass = (id: number) => Math.floor(id / 1_000_000);
export const globalIdRow = (id: number) => id % 1_000_000;

export const Resource = z.enum([
  "gold",
  "elixir",
  "darkElixir",
  "builderGold",
  "builderElixir",
  "shinyOre",
  "glowyOre",
  "starryOre",
]);
export type Resource = z.infer<typeof Resource>;

export const Cost = z.object({ resource: Resource, amount: z.number().int().nonnegative() });
export type Cost = z.infer<typeof Cost>;

export const UpgradeLevel = z.object({
  level: z.number().int().positive(),
  cost: Cost.array(),
  durationSeconds: z.number().int().nonnegative(),
  /** Town Hall (or Builder Hall) level that unlocks this level. */
  hallLevel: z.number().int().positive(),
});
export type UpgradeLevel = z.infer<typeof UpgradeLevel>;

export const Upgradable = z.object({
  /** Global id, matching the `data` field of the in-game village export. */
  id: z.number().int().nonnegative(),
  /** Stable slug used in URLs and asset names, e.g. `cannon`. */
  key: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  kind: z.enum(["building", "trap", "wall", "troop", "spell", "siege", "hero", "pet", "equipment"]),
  village: z.enum(["home", "builderBase"]),
  /** Footprint in tiles, for buildings and traps. */
  size: z.number().int().positive().optional(),
  /** How many may be built at each hall level, indexed from hall level 1. */
  countByHall: z.number().int().nonnegative().array().optional(),
  levels: UpgradeLevel.array().min(1),
});
export type Upgradable = z.infer<typeof Upgradable>;

export const GameDataBundle = z.object({
  /** Game version the data was extracted from, e.g. `17.123.4`. */
  gameVersion: z.string(),
  extractedAt: z.iso.datetime(),
  items: Upgradable.array(),
});
export type GameDataBundle = z.infer<typeof GameDataBundle>;
