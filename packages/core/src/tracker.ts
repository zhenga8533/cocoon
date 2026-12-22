import type { GameDataBundle, Upgradable, UpgradeLevel, Village } from "@cocoon/game-data";
import { CATEGORIES, type Category, categoryOf, maxLevelAt, poolOf } from "./planner";
import type { Pool } from "./scheduler";
import type { VillageExport, VillageExportItem } from "./villageExport";
import {
  buildersOf,
  copiesAllowed,
  copiesOwned,
  EXPORT_LISTS,
  type ExportList,
  hallLevelOf,
  isHall,
  isSupercharging,
  markSupercharging,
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
  /** The level reached (for a supercharge, the level the building stays at). */
  level: number;
  /** The supercharge reached, when the upgrade was a supercharge. */
  supercharge?: number;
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
  // Whether a timer is a supercharge rests on the hall the upgrade started under.
  const halls: Record<Village, number> = {
    home: hallLevelOf(bundle, village, "home"),
    builderBase: hallLevelOf(bundle, village, "builderBase"),
  };
  // A hall that goes up may allow levels past the ones being supercharged.
  let before = village;
  for (const which of ["home", "builderBase"] as const) {
    const hall = village[PLACED_LISTS[which].building].find((entry) => {
      const item = byId.get(entry.data);
      return item && isHall(item) && entry.timer && entry.timer <= elapsed;
    });
    if (hall) before = markSupercharging(bundle, before, which);
  }
  const finished: FinishedUpgrade[] = [];
  const next: VillageExport = { ...village, timestamp: now };
  for (const list of LISTS) {
    next[list] = tidy(
      before[list].map((entry) => {
        if (!entry.timer) return entry;
        if (entry.timer > elapsed) return { ...entry, timer: entry.timer - elapsed };
        const { timer, supercharging: _, ...rest } = entry;
        const item = byId.get(entry.data);
        const charged =
          item && isSupercharging(item, entry, halls[item.village])
            ? (entry.supercharge ?? 0) + 1
            : undefined;
        const level = charged ? (entry.lvl ?? 0) : (entry.lvl ?? 0) + 1;
        if (item) {
          finished.push({
            key: item.key,
            name: item.name,
            level,
            ...(charged ? { supercharge: charged } : {}),
            count: entry.cnt ?? 1,
            finishedAt: from + timer,
          });
        }
        return charged ? { ...rest, supercharge: charged } : { ...rest, lvl: level };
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
  /** Start this supercharge instead of a level: the copies stay at `fromLevel`. */
  supercharge?: number;
}

/**
 * The village with an upgrade started now: a copy at `fromLevel` begins its upgrade to the next
 * level (or its next supercharge), on a timer for that upgrade's time (less any boost). Upgrades
 * with no time, such as walls and hero equipment, are done at once. A new level clears the copy's
 * supercharges.
 */
export function startUpgrade(
  bundle: GameDataBundle,
  village: VillageExport,
  { key, fromLevel, count = 1, timeReduction = {}, supercharge }: StartOptions,
): VillageExport {
  const item = bundle.items.find((i) => i.key === key);
  if (!item) throw new TrackerError(`Unknown item: ${key}`);
  const level = supercharge
    ? item.supercharges?.find((s) => s.level === supercharge)
    : item.levels.find((l) => l.level === fromLevel + 1);
  if (!level) {
    throw new TrackerError(
      supercharge
        ? `${item.name} has no supercharge ${supercharge}.`
        : `${item.name} has no level ${fromLevel + 1}.`,
    );
  }
  if (supercharge && fromLevel === 0) {
    throw new TrackerError(`${item.name} isn't built: it can't be supercharged.`);
  }
  const reduction = Math.min(0.9, Math.max(0, timeReduction[poolOf(categoryOf(item))] ?? 0));
  const seconds = Math.round(level.durationSeconds * (1 - reduction));
  if (seconds > 0 && count > 1) {
    throw new TrackerError("Only upgrades that finish at once can be started several at a time.");
  }
  const started = (entry: VillageExportItem): VillageExportItem => {
    const { timer: _idle, supercharge: charged, ...rest } = entry;
    if (supercharge) {
      return seconds > 0
        ? {
            ...rest,
            lvl: fromLevel,
            ...(charged ? { supercharge: charged } : {}),
            cnt: 1,
            timer: seconds,
          }
        : { ...rest, lvl: fromLevel, supercharge, cnt: 1 };
    }
    return seconds > 0
      ? { ...rest, lvl: fromLevel, cnt: 1, timer: seconds }
      : { ...rest, lvl: fromLevel + 1, cnt: 1 };
  };

  // A merge takes the buildings it's made from. A new merged building can't be made without
  // them; a hall level takes what there is.
  let next: VillageExport = { ...village };
  for (const merge of supercharge ? [] : (level.merges ?? [])) {
    const source = bundle.items.find((i) => i.id === merge.id);
    const { village: rest, missing } = takeCopies(next, merge.id, merge.level, merge.count * count);
    if (missing > 0 && !isHall(item)) {
      throw new TrackerError(
        `${item.name} needs ${merge.count * count} ${source?.name ?? "building"} at level ${merge.level} to merge.`,
      );
    }
    next = rest;
  }
  if (fromLevel === 0) {
    if (item.kind !== "building" && item.kind !== "trap") {
      throw new TrackerError(`${item.name} isn't built: it can't start from level 0.`);
    }
    const list = PLACED_LISTS[item.village][item.kind === "trap" ? "trap" : "building"];
    const built = Array.from({ length: count }, () => started({ data: item.id }));
    next[list] = tidy([...next[list], ...built]);
    return next;
  }
  let left = count;
  for (const list of EXPORT_LISTS[item.village]) {
    if (left === 0) break;
    const entries: VillageExportItem[] = [];
    for (const entry of next[list]) {
      const idle =
        entry.data === item.id &&
        (entry.lvl ?? 0) === fromLevel &&
        !entry.timer &&
        (!supercharge || (entry.supercharge ?? 0) === supercharge - 1);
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
      supercharge
        ? `There ${count === 1 ? "isn't a" : `aren't ${count}`} ${item.name} at level ${fromLevel} ready for supercharge ${supercharge}.`
        : `There ${count === 1 ? "isn't a" : `aren't ${count}`} ${item.name} at level ${fromLevel} to upgrade.`,
    );
  }
  return next;
}

/**
 * The village with an upgrade underway finished now (with gems, a Book or a Hammer, say); with
 * `supercharge`, the supercharge of a copy at `fromLevel` instead.
 */
export function finishUpgrade(
  bundle: GameDataBundle,
  village: VillageExport,
  { key, fromLevel, supercharge }: { key: string; fromLevel: number; supercharge?: number },
): VillageExport {
  const item = bundle.items.find((i) => i.key === key);
  if (!item) throw new TrackerError(`Unknown item: ${key}`);
  const hall = hallLevelOf(bundle, village, item.village);
  const before = isHall(item) ? markSupercharging(bundle, village, item.village) : village;
  const next: VillageExport = { ...before };
  for (const list of EXPORT_LISTS[item.village]) {
    const index = before[list].findIndex(
      (e) =>
        e.data === item.id &&
        (e.lvl ?? 0) === fromLevel &&
        e.timer &&
        (supercharge
          ? isSupercharging(item, e, hall) && (e.supercharge ?? 0) === supercharge - 1
          : !isSupercharging(item, e, hall)),
    );
    if (index < 0) continue;
    const { timer: _done, supercharging: _, ...rest } = before[list][index] as VillageExportItem;
    const entries = before[list].slice();
    entries[index] = supercharge ? { ...rest, supercharge } : { ...rest, lvl: fromLevel + 1 };
    next[list] = tidy(entries);
    return next;
  }
  throw new TrackerError(
    supercharge
      ? `No ${item.name} supercharge ${supercharge} is underway.`
      : `No ${item.name} upgrade to level ${fromLevel + 1} is underway.`,
  );
}

/** An upgrade underway in a village. */
export interface UnderwayUpgrade {
  item: Upgradable;
  /** The level the copies are at. */
  fromLevel: number;
  /** The supercharge it reaches, when it's a supercharge rather than a level. */
  supercharge?: number;
  count: number;
  secondsLeft: number;
  pool: Pool;
}

/** Upgrades underway in a village (home unless `which` says), from the timers in its entries. */
export function upgradesUnderway(
  bundle: GameDataBundle,
  village: VillageExport,
  which: Village = "home",
): UnderwayUpgrade[] {
  const byId = new Map(bundle.items.map((item) => [item.id, item]));
  const hall = hallLevelOf(bundle, village, which);
  return EXPORT_LISTS[which]
    .flatMap((list) =>
      village[list].flatMap((entry): UnderwayUpgrade[] => {
        const item = byId.get(entry.data);
        if (!entry.timer || !item || item.village !== which) return [];
        const charging = isSupercharging(item, entry, hall);
        return [
          {
            item,
            fromLevel: entry.lvl ?? 0,
            ...(charging ? { supercharge: (entry.supercharge ?? 0) + 1 } : {}),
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
  /** The level they'd reach (or, for a supercharge, the supercharge): its cost and time. */
  next: UpgradeLevel;
  /** The supercharge they'd reach, when this is a supercharge rather than a level. */
  supercharge?: number;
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
      let allowed =
        copiesAllowed(bundle, item, townHall, (into) => copiesOwned(village, into)) ?? have;
      // A merged building is made from others: only as many as there are copies ready to merge.
      for (const merge of item.levels[0]?.merges ?? []) {
        const ready = Math.floor(mergeable(entries, merge.id, merge.level) / merge.count);
        allowed = Math.min(allowed, have + ready);
      }
      if (allowed > have) idle.set(0, (idle.get(0) ?? 0) + allowed - have);
    }
    const category = categoryOf(item);
    for (const [fromLevel, count] of idle) {
      const next = item.levels.find((l) => l.level === fromLevel + 1);
      if (!next || next.hallLevel > townHall) continue;
      if (next.requires && (built.get(next.requires.id) ?? 0) < next.requires.level) continue;
      out.push({ item, category, pool: poolOf(category), fromLevel, count, next });
    }
    // Copies at the top level the hall allows can take their next supercharge.
    const top = maxLevelAt(item, townHall);
    const charges = new Map<number, number>();
    for (const e of mine) {
      if (e.timer || top === 0 || (e.lvl ?? 0) < top) continue;
      const supercharge = (e.supercharge ?? 0) + 1;
      charges.set(supercharge, (charges.get(supercharge) ?? 0) + (e.cnt ?? 1));
    }
    for (const [supercharge, count] of charges) {
      const next = item.supercharges?.find((s) => s.level === supercharge);
      if (!next || next.hallLevel > townHall) continue;
      out.push({
        item,
        category,
        pool: poolOf(category),
        fromLevel: top,
        count,
        next,
        supercharge,
      });
    }
  }
  const order = (c: Category) => CATEGORIES.indexOf(c);
  return out.sort(
    (a, b) =>
      order(a.category) - order(b.category) ||
      a.item.name.localeCompare(b.item.name) ||
      a.fromLevel - b.fromLevel ||
      (a.supercharge ?? 0) - (b.supercharge ?? 0),
  );
}

/**
 * The village with `count` idle copies of building `id` at `level` or above taken away, lowest
 * first, for a merge; `missing` says how many it couldn't find.
 */
function takeCopies(
  village: VillageExport,
  id: number,
  level: number,
  count: number,
): { village: VillageExport; missing: number } {
  const next: VillageExport = { ...village };
  let left = count;
  const lists = LISTS.filter((list) => village[list].some((e) => e.data === id));
  const fits = (e: VillageExportItem) => e.data === id && !e.timer && (e.lvl ?? 0) >= level;
  const levels = lists
    .flatMap((list) => village[list].filter(fits).map((e) => e.lvl ?? 0))
    .sort((a, b) => a - b);
  for (const at of new Set(levels)) {
    for (const list of lists) {
      if (left === 0) break;
      next[list] = next[list].flatMap((entry) => {
        if (left === 0 || !fits(entry) || (entry.lvl ?? 0) !== at) return [entry];
        const have = entry.cnt ?? 1;
        const take = Math.min(have, left);
        left -= take;
        return have > take ? [{ ...entry, cnt: have - take }] : [];
      });
    }
  }
  return { village: next, missing: left };
}

/** Idle copies of building `id` at `level` or above, which a merge could take. */
const mergeable = (entries: readonly VillageExportItem[], id: number, level: number) =>
  entries
    .filter((e) => e.data === id && !e.timer && (e.lvl ?? 0) >= level)
    .reduce((sum, e) => sum + (e.cnt ?? 1), 0);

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
  /** Builders it has, when not the export's count. */
  builders = buildersOf(bundle, village, which),
): WorkerStatus {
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
