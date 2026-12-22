import type { GameDataBundle, Upgradable, Village } from "@cocoon/game-data";
import { maxLevelAt } from "./planner";
import type { VillageExport, VillageExportItem } from "./villageExport";

/** Each village's hall, whose level the village is known by, and its walls. */
const HALLS: Record<Village, string> = { home: "town-hall", builderBase: "builder-hall-bb" };
const WALLS: Record<Village, string> = { home: "wall", builderBase: "wall-bb" };

/** The building a village's level is named for: the Town Hall or the Builder Hall. */
export const isHall = (item: Upgradable) => HALLS[item.village] === item.key;
export const isWall = (item: Upgradable) => WALLS[item.village] === item.key;

/** The village's hall in the game data. */
export const hallOf = (bundle: GameDataBundle, village: Village) =>
  bundle.items.find((item) => item.village === village && isHall(item));

export type ExportList =
  | "buildings"
  | "traps"
  | "units"
  | "siege_machines"
  | "spells"
  | "heroes"
  | "pets"
  | "equipment"
  | "guardians"
  | "buildings2"
  | "traps2"
  | "units2"
  | "heroes2";

/** The lists of a village export that hold each village's items. */
export const EXPORT_LISTS: Record<Village, readonly ExportList[]> = {
  home: [
    "buildings",
    "traps",
    "units",
    "siege_machines",
    "spells",
    "heroes",
    "pets",
    "equipment",
    "guardians",
  ],
  builderBase: ["buildings2", "traps2", "units2", "heroes2"],
};

/** Where an export keeps a village's buildings and traps. */
export const PLACED_LISTS: Record<Village, { building: ExportList; trap: ExportList }> = {
  home: { building: "buildings", trap: "traps" },
  builderBase: { building: "buildings2", trap: "traps2" },
};

/** The village's hall level, or 0 when the export has none. */
export function hallLevelOf(
  bundle: GameDataBundle,
  village: VillageExport,
  which: Village = "home",
): number {
  const hall = hallOf(bundle, which);
  if (!hall) return 0;
  return Math.max(
    0,
    ...village[PLACED_LISTS[which].building]
      .filter((b) => b.data === hall.id)
      .map((b) => b.lvl ?? 0),
  );
}

/**
 * The builders a village has. At home: one per Builder's Hut, plus B.O.B once his hut is built.
 * On the Builder Base: the Master Builder, joined by O.T.T.O once his Outpost stands.
 */
export function buildersOf(
  bundle: GameDataBundle,
  village: VillageExport,
  which: Village = "home",
) {
  const copies = (key: string) => {
    const item = bundle.items.find((i) => i.key === key && i.village === which);
    return village[PLACED_LISTS[which].building]
      .filter((entry) => item && entry.data === item.id)
      .reduce((sum, entry) => sum + (entry.cnt ?? 1), 0);
  };
  if (which === "builderBase") return 1 + (copies("ottos-outpost-bb") > 0 ? 1 : 0);
  return Math.max(1, copies("builders-hut") + (copies("bobs-hut") > 0 ? 1 : 0));
}

/**
 * Whether an entry's timer is for a supercharge rather than a level: a building can't go past the
 * top level its Town Hall allows, so a timer there is the next supercharge. One still running when
 * the hall goes up is marked, as the new hall may allow a higher level (see `markSupercharging`).
 */
export const isSupercharging = (item: Upgradable, entry: VillageExportItem, hallLevel: number) =>
  Boolean(entry.timer) &&
  Boolean(item.supercharges?.length) &&
  (entry.lvl ?? 0) > 0 &&
  (entry.supercharging === true || (entry.lvl ?? 0) >= maxLevelAt(item, hallLevel));

/** A village's supercharges underway marked as such, for when its hall is about to go up. */
export function markSupercharging(
  bundle: GameDataBundle,
  village: VillageExport,
  which: Village,
): VillageExport {
  const byId = new Map(bundle.items.map((item) => [item.id, item]));
  const hall = hallLevelOf(bundle, village, which);
  const next = { ...village };
  for (const list of EXPORT_LISTS[which]) {
    next[list] = village[list].map((entry) => {
      const item = byId.get(entry.data);
      return item && isSupercharging(item, entry, hall) ? { ...entry, supercharging: true } : entry;
    });
  }
  return next;
}

/** A building merged into another: `count` copies at `level` go into each `into` built. */
export interface MergeUse {
  into: Upgradable;
  /** The level of `into` that merges them: 1 for a merged building, or a hall's level. */
  intoLevel: number;
  /** The level the merged copies must be at. */
  level: number;
  count: number;
}

const mergeIndex = new WeakMap<GameDataBundle, Map<number, MergeUse[]>>();

/** What a building's copies are merged into, from the game data's merges. */
export function mergeUsesOf(bundle: GameDataBundle, id: number): readonly MergeUse[] {
  let index = mergeIndex.get(bundle);
  if (!index) {
    index = new Map();
    for (const into of bundle.items) {
      for (const level of into.levels) {
        for (const merge of level.merges ?? []) {
          const uses = index.get(merge.id) ?? [];
          uses.push({ into, intoLevel: level.level, level: merge.level, count: merge.count });
          index.set(merge.id, uses);
        }
      }
    }
    mergeIndex.set(bundle, index);
  }
  return index.get(id) ?? [];
}

/**
 * Copies of a building a hall level allows, less those merged into others: into the hall itself
 * from the hall level that merges it, and `count` for each copy of a merged building, of which
 * `mergedCopies` says how many there are (the ones built, or the ones a finished base has).
 * `mergedHall` is the hall doing the merging, when it isn't the one whose copies are asked for.
 * Undefined when the game data gives no count.
 */
export function copiesAllowed(
  bundle: GameDataBundle,
  item: Upgradable,
  hallLevel: number,
  mergedCopies: (into: Upgradable) => number,
  mergedHall = hallLevel,
): number | undefined {
  const allowed = item.countByHall?.[hallLevel - 1];
  if (allowed === undefined) return undefined;
  let gone = 0;
  for (const use of mergeUsesOf(bundle, item.id)) {
    const copies = isHall(use.into)
      ? mergedHall >= use.intoLevel
        ? 1
        : 0
      : mergedCopies(use.into);
    gone += use.count * copies;
  }
  return Math.max(0, allowed - gone);
}

/** How many copies of an item a village has, built or underway. */
export function copiesOwned(village: VillageExport, item: Upgradable): number {
  let count = 0;
  for (const list of EXPORT_LISTS[item.village]) {
    for (const entry of village[list]) if (entry.data === item.id) count += entry.cnt ?? 1;
  }
  return count;
}

/** Copies of merged buildings a finished base at a hall level has: as many as it allows. */
export const mergedAtMax = (hallLevel: number) => (into: Upgradable) =>
  into.countByHall?.[hallLevel - 1] ?? 0;
