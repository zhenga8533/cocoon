import type { GameDataBundle, Upgradable, UpgradeLevel, Village } from "@cocoon/game-data";
import { CATEGORIES, type Category, categoryOf, poolOf } from "./planner";
import type { Pool } from "./scheduler";
import type { VillageExport, VillageExportItem } from "./villageExport";
import {
  buildersOf,
  EXPORT_LISTS,
  type ExportList,
  hallLevelOf,
  isHall,
  PLACED_LISTS,
} from "./villages";

/**
 * Keeping a saved village up to date between exports: running its upgrade timers forward to now,
 * and recording upgrades started or finished in the game since.
 *
 * An export's timers count down from the moment it was taken (`timestamp`). Every change here
 * expects the village to have been advanced to now first, so one timestamp holds for every timer.
 */

/** Every list with timers, in both villages. */
const LISTS: readonly ExportList[] = [...EXPORT_LISTS.home, ...EXPORT_LISTS.builderBase];

export class TrackerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TrackerError";
  }
}

export interface FinishedUpgrade {
  key: string;
  name: string;
  /** The level reached. */
  level: number;
  count: number;
  /** When it finished, in Unix seconds. */
  finishedAt: number;
}

/** When an export was taken, in Unix seconds. Exports use seconds; milliseconds are accepted too. */
export function exportTime(village: VillageExport): number | undefined {
  const { timestamp } = village;
  if (timestamp === undefined || timestamp <= 0) return undefined;
  return timestamp > 1e12 ? Math.floor(timestamp / 1000) : timestamp;
}

/**
 * The village as it is at `now` (Unix seconds), if it was as exported at `from`: every timer runs
 * down by the time between, and upgrades whose timers run out reach their next level. The result
 * is stamped with `now`. Also says which upgrades finished, soonest first.
 */
export function advanceVillage(
  bundle: GameDataBundle,
  village: VillageExport,
  from: number,
  now: number,
): { village: VillageExport; finished: FinishedUpgrade[] } {
  const elapsed = Math.max(0, now - from);
  const byId = new Map(bundle.items.map((item) => [item.id, item]));
  const finished: FinishedUpgrade[] = [];
  const next: VillageExport = { ...village, timestamp: now };
  for (const list of LISTS) {
    next[list] = tidy(
      village[list].map((entry) => {
        if (!entry.timer) return entry;
        if (entry.timer > elapsed) return { ...entry, timer: entry.timer - elapsed };
        const { timer, ...rest } = entry;
        const level = (entry.lvl ?? 0) + 1;
        const item = byId.get(entry.data);
        if (item) {
          finished.push({
            key: item.key,
            name: item.name,
            level,
            count: entry.cnt ?? 1,
            finishedAt: from + timer,
          });
        }
        return { ...rest, lvl: level };
      }),
    );
  }
  // Helpers' rest runs down too; once over, they can work now.
  next.helpers = village.helpers.map((helper) =>
    helper.helper_cooldown
      ? { ...helper, helper_cooldown: Math.max(0, helper.helper_cooldown - elapsed) }
      : helper,
  );
  // So does the Clock Tower's.
  const clockTower = village.boosts?.clocktower_cooldown;
  if (village.boosts && clockTower) {
    next.boosts = { ...village.boosts, clocktower_cooldown: Math.max(0, clockTower - elapsed) };
  }
  finished.sort((a, b) => a.finishedAt - b.finishedAt);
  return { village: next, finished };
}

export interface StartOptions {
  /** The item's game-data key, e.g. `archer-tower`. */
  key: string;
  /** The level the copies are at now; 0 builds a new copy of a building or trap. */
  fromLevel: number;
  /** How many copies to upgrade; more than one only for upgrades that finish at once. */
  count?: number;
  /** Share of upgrade time taken off by Gold Pass boosts, per worker. */
  timeReduction?: Partial<Record<Pool, number>>;
}

/**
 * The village with an upgrade started now: a copy at `fromLevel` begins its upgrade to the next
 * level, on a timer for that level's time (less any boost). Upgrades with no time, such as walls
 * and hero equipment, are done at once.
 */
export function startUpgrade(
  bundle: GameDataBundle,
  village: VillageExport,
  { key, fromLevel, count = 1, timeReduction = {} }: StartOptions,
): VillageExport {
  const item = bundle.items.find((i) => i.key === key);
  if (!item) throw new TrackerError(`Unknown item: ${key}`);
  const level = item.levels.find((l) => l.level === fromLevel + 1);
  if (!level) throw new TrackerError(`${item.name} has no level ${fromLevel + 1}.`);
  const reduction = Math.min(0.9, Math.max(0, timeReduction[poolOf(categoryOf(item))] ?? 0));
  const seconds = Math.round(level.durationSeconds * (1 - reduction));
  if (seconds > 0 && count > 1) {
    throw new TrackerError("Only upgrades that finish at once can be started several at a time.");
  }
  const started = (entry: VillageExportItem): VillageExportItem => {
    const { timer: _idle, ...rest } = entry;
    return seconds > 0
      ? { ...rest, lvl: fromLevel, cnt: 1, timer: seconds }
      : { ...rest, lvl: fromLevel + 1, cnt: 1 };
  };

  const next: VillageExport = { ...village };
  if (fromLevel === 0) {
    if (item.kind !== "building" && item.kind !== "trap") {
      throw new TrackerError(`${item.name} isn't built: it can't start from level 0.`);
    }
    const list = PLACED_LISTS[item.village][item.kind === "trap" ? "trap" : "building"];
    const built = Array.from({ length: count }, () => started({ data: item.id }));
    next[list] = tidy([...village[list], ...built]);
    return next;
  }

  let left = count;
  for (const list of EXPORT_LISTS[item.village]) {
    if (left === 0) break;
    const entries: VillageExportItem[] = [];
    for (const entry of village[list]) {
      const idle = entry.data === item.id && (entry.lvl ?? 0) === fromLevel && !entry.timer;
      if (!idle || left === 0) {
        entries.push(entry);
        continue;
      }
      const have = entry.cnt ?? 1;
      const take = Math.min(have, left);
      left -= take;
      if (have > take) entries.push({ ...entry, cnt: have - take });
      for (let n = 0; n < take; n++) entries.push(started(entry));
    }
    next[list] = tidy(entries);
  }
  if (left > 0) {
    throw new TrackerError(
      `There ${count === 1 ? "isn't a" : `aren't ${count}`} ${item.name} at level ${fromLevel} to upgrade.`,
    );
  }
  return next;
}

/** The village with an upgrade underway finished now (with gems, a Book or a Hammer, say). */
export function finishUpgrade(
  bundle: GameDataBundle,
  village: VillageExport,
  { key, fromLevel }: { key: string; fromLevel: number },
): VillageExport {
  const item = bundle.items.find((i) => i.key === key);
  if (!item) throw new TrackerError(`Unknown item: ${key}`);
  const next: VillageExport = { ...village };
  for (const list of EXPORT_LISTS[item.village]) {
    const index = village[list].findIndex(
      (e) => e.data === item.id && (e.lvl ?? 0) === fromLevel && e.timer,
    );
    if (index < 0) continue;
    const { timer: _done, ...rest } = village[list][index] as VillageExportItem;
    const entries = village[list].slice();
    entries[index] = { ...rest, lvl: fromLevel + 1 };
    next[list] = tidy(entries);
    return next;
  }
  throw new TrackerError(`No ${item.name} upgrade to level ${fromLevel + 1} is underway.`);
}

/** Upgrades underway in a village (home unless `which` says), from the timers in its entries. */
export function upgradesUnderway(
  bundle: GameDataBundle,
  village: VillageExport,
  which: Village = "home",
): { item: Upgradable; fromLevel: number; count: number; secondsLeft: number; pool: Pool }[] {
  const byId = new Map(bundle.items.map((item) => [item.id, item]));
  return EXPORT_LISTS[which]
    .flatMap((list) =>
      village[list].flatMap((entry) => {
        const item = byId.get(entry.data);
        if (!entry.timer || !item || item.village !== which) return [];
        return [
          {
            item,
            fromLevel: entry.lvl ?? 0,
            count: entry.cnt ?? 1,
            secondsLeft: entry.timer,
            pool: poolOf(categoryOf(item)),
          },
        ];
      }),
    )
    .sort((a, b) => a.secondsLeft - b.secondsLeft);
}

export interface AvailableUpgrade {
  item: Upgradable;
  category: Category;
  pool: Pool;
  /** The level the copies are at; 0 for a copy not built yet. */
  fromLevel: number;
  /** Idle copies at that level (or copies the Town Hall allows that aren't built). */
  count: number;
  /** The level they'd reach: its cost and time. */
  next: UpgradeLevel;
}

/**
 * Upgrades that could start now: idle copies whose next level the Town Hall allows and whose
 * Laboratory, Pet House, Blacksmith or Hero Hall is high enough, and buildings the Town Hall allows
 * more of. Grouped by category, then by name and level. On the Builder Base (`which`), the Builder
 * Hall stands in for the Town Hall.
 */
export function availableUpgrades(
  bundle: GameDataBundle,
  village: VillageExport,
  which: Village = "home",
): AvailableUpgrade[] {
  const townHall = hallLevelOf(bundle, village, which);
  const home = bundle.items.filter((item) => item.village === which);
  const entries = EXPORT_LISTS[which].flatMap((list) => village[list]);
  /** Highest finished level of each item, for the building levels upgrades need. */
  const built = new Map<number, number>();
  for (const e of entries) built.set(e.data, Math.max(built.get(e.data) ?? 0, e.lvl ?? 0));

  const out: AvailableUpgrade[] = [];
  for (const item of home) {
    const mine = entries.filter((e) => e.data === item.id);
    const idle = new Map<number, number>();
    for (const e of mine) {
      if (!e.timer) idle.set(e.lvl ?? 0, (idle.get(e.lvl ?? 0) ?? 0) + (e.cnt ?? 1));
    }
    const placed = item.kind === "building" || item.kind === "trap";
    if (placed && !isHall(item)) {
      const have = mine.reduce((sum, e) => sum + (e.cnt ?? 1), 0);
      const allowed = item.countByHall?.[townHall - 1] ?? have;
      if (allowed > have) idle.set(0, (idle.get(0) ?? 0) + allowed - have);
    }
    const category = categoryOf(item);
    for (const [fromLevel, count] of idle) {
      const next = item.levels.find((l) => l.level === fromLevel + 1);
      if (!next || next.hallLevel > townHall) continue;
      if (next.requires && (built.get(next.requires.id) ?? 0) < next.requires.level) continue;
      out.push({ item, category, pool: poolOf(category), fromLevel, count, next });
    }
  }
  const order = (c: Category) => CATEGORIES.indexOf(c);
  return out.sort(
    (a, b) =>
      order(a.category) - order(b.category) ||
      a.item.name.localeCompare(b.item.name) ||
      a.fromLevel - b.fromLevel,
  );
}

/**
 * Merges idle entries that differ only in count, so tracked changes don't splinter the export
 * into one entry per copy. Entries with a timer stay apart.
 */
function tidy(entries: readonly VillageExportItem[]): VillageExportItem[] {
  const out: VillageExportItem[] = [];
  const idle = new Map<string, number>();
  for (const entry of entries) {
    if (entry.timer) {
      out.push(entry);
      continue;
    }
    const { cnt, ...rest } = entry;
    const key = JSON.stringify(rest, Object.keys(rest).sort());
    const at = idle.get(key);
    if (at === undefined) {
      idle.set(key, out.length);
      out.push(entry);
    } else {
      const kept = out[at] as VillageExportItem;
      out[at] = { ...kept, cnt: (kept.cnt ?? 1) + (cnt ?? 1) };
    }
  }
  return out;
}

/** How a village's workers are doing right now. */
export interface WorkerStatus {
  /** Builders the village has (see `buildersOf`). */
  builders: number;
  /** Builders on an upgrade. */
  busy: number;
  /** Seconds until the next builder frees up, or null when none is busy. */
  nextBuilderSeconds: number | null;
  /** Seconds left on the research, or null when the Laboratory (or Star Laboratory) is idle. */
  labSeconds: number | null;
}

/** What a village's builders and Laboratory are doing, from the timers in its entries. */
export function workerStatus(
  bundle: GameDataBundle,
  village: VillageExport,
  which: Village = "home",
): WorkerStatus {
  const builders = buildersOf(bundle, village, which);
  const underway = upgradesUnderway(bundle, village, which);
  const building = underway.filter((u) => u.pool === "builder");
  return {
    builders,
    busy: Math.min(
      builders,
      building.reduce((sum, u) => sum + u.count, 0),
    ),
    nextBuilderSeconds: building[0]?.secondsLeft ?? null,
    labSeconds: underway.find((u) => u.pool === "lab")?.secondsLeft ?? null,
  };
}
