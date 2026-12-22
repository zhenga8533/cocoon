import { z } from "zod";

/**
 * The game can copy a JSON snapshot of the account from its settings. Unlike the official API, it
 * includes building, trap and wall levels, which the upgrade planner needs.
 *
 * PROVISIONAL: the shape below is deliberately loose. Pin it down against real exports (keep a few
 * anonymised ones in test/fixtures) before relying on more fields. Unknown keys are kept.
 */
export const VillageExportItem = z.looseObject({
  /** The item's global id (see `@cocoon/game-data`): class * 1_000_000 plus its number. */
  data: z.number().int().nonnegative(),
  lvl: z.number().int().nonnegative().optional(),
  /** How many of this item are at this level (walls, for example). */
  cnt: z.number().int().positive().max(1000).optional(),
  /** Seconds left on an upgrade in progress (or a supercharge, for a building at its max). */
  timer: z.number().nonnegative().optional(),
  /** Supercharges done on a building at the top level its Town Hall allows. */
  supercharge: z.number().int().nonnegative().optional(),
  /** Added by Cocoon: the timer is a supercharge's, begun before the Town Hall last went up. */
  supercharging: z.boolean().optional(),
});
export type VillageExportItem = z.infer<typeof VillageExportItem>;

const items = VillageExportItem.array().default([]);

/** A helper (Builder's Apprentice, Lab Assistant…): its level, and how long until it can work. */
export const VillageExportHelper = VillageExportItem.extend({
  /** Seconds until it can work again; absent or 0 when it can work now. */
  helper_cooldown: z.number().nonnegative().optional(),
});
export type VillageExportHelper = z.infer<typeof VillageExportHelper>;

export const VillageExport = z.looseObject({
  tag: z.string().optional(),
  timestamp: z.number().optional(),
  buildings: items,
  traps: items,
  units: items,
  siege_machines: items,
  spells: items,
  heroes: items,
  pets: items,
  equipment: items,
  guardians: items,
  /** The Builder Base's buildings, traps, troops and heroes. */
  buildings2: items,
  traps2: items,
  units2: items,
  heroes2: items,
  helpers: VillageExportHelper.array().default([]),
  /** Boost timers, such as how long until the Builder Base's Clock Tower can boost again. */
  boosts: z
    .looseObject({
      /** Seconds until the Clock Tower's free boost is ready; absent or 0 when it is now. */
      clocktower_cooldown: z.number().nonnegative().optional(),
    })
    .optional(),
});
export type VillageExport = z.infer<typeof VillageExport>;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseVillageExport(text: string): ParseResult<VillageExport> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: "That isn't valid JSON. Copy the export again and paste all of it.",
    };
  }
  const result = VillageExport.safeParse(json);
  if (!result.success) {
    return { ok: false, error: `Unexpected export format: ${z.prettifyError(result.error)}` };
  }
  return { ok: true, value: result.data };
}

export interface VillageExportSummary {
  tag: string | undefined;
  buildings: number;
  traps: number;
  upgradesInProgress: number;
}

const count = (list: readonly VillageExportItem[]) =>
  list.reduce((total, item) => total + (item.cnt ?? 1), 0);

export function summarizeVillageExport(village: VillageExport): VillageExportSummary {
  const all = [
    village.buildings,
    village.traps,
    village.units,
    village.siege_machines,
    village.spells,
    village.heroes,
    village.pets,
    village.equipment,
    village.guardians,
    village.buildings2,
    village.traps2,
    village.units2,
    village.heroes2,
  ].flat();
  return {
    tag: village.tag,
    buildings: count(village.buildings),
    traps: count(village.traps),
    upgradesInProgress: all.filter((item) => (item.timer ?? 0) > 0).length,
  };
}
