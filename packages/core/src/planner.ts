import type {
  GameDataBundle,
  Resource,
  Upgradable,
  UpgradeLevel,
  Village,
} from "@cocoon/game-data";
import { addEither, addLevelCost, type EitherCost } from "./cost";
import { applyMagicItems, type MagicItem, type MagicTask } from "./magicItems";
import {
  POOLS,
  type Pool,
  type Schedule,
  type ScheduleOptions,
  type Speedup,
  scheduleUpgrades,
} from "./scheduler";
import type { VillageExport, VillageExportItem } from "./villageExport";
import {
  buildersOf,
  copiesAllowed,
  EXPORT_LISTS,
  hallLevelOf,
  hallOf,
  isHall,
  isSupercharging,
  isWall,
  mergeUsesOf,
} from "./villages";

/** How the planner groups items; each group is worked on by one kind of worker. */
export type Category =
  "buildings" | "walls" | "traps" | "heroes" | "guardians" | "research" | "pets" | "equipment";

export const CATEGORIES: readonly Category[] = [
  "buildings",
  "traps",
  "heroes",
  "guardians",
  "walls",
  "research",
  "pets",
  "equipment",
];

/** Categories whose upgrades occupy a builder. Walls are instant, so they never do. */
export const BUILDER_CATEGORIES: readonly Category[] = [
  "buildings",
  "traps",
  "heroes",
  "guardians",
];

/** Categories left out of the rush score: walls and equipment don't make a base rushed. */
const RUSH_EXCLUDED: ReadonlySet<Category> = new Set(["walls", "equipment"]);

/**
 * When to start each Town Hall upgrade. `max` waits until every builder upgrade the current Town
 * Hall allows is done; `rush` starts it on the first free builder.
 */
export type Strategy = "max" | "rush";

export type ResourceTotals = Partial<Record<Resource, number>>;

export interface Totals {
  /** What only one resource pays, by resource. */
  cost: ResourceTotals;
  /** What any one of two resources pays: walls from the level that takes gold or elixir. */
  either: EitherCost[];
  /** Sum of every remaining upgrade's time, after time reductions: worker-time, not calendar. */
  durationSeconds: number;
  /** Remaining level-ups, counting each copy of an item. */
  upgrades: number;
  /** Progress weights: upgrade time, or cost where upgrades are instant. */
  done: number;
  total: number;
}

export interface ItemCopies {
  level: number;
  count: number;
  /** Seconds left on the upgrade to `level + 1` (or the next supercharge), which is paid for. */
  inProgressSeconds?: number;
  /** Supercharges done on these copies. */
  supercharge?: number;
  /** The upgrade underway is the next supercharge, not a level. */
  supercharging?: true;
  /** The Town Hall that allows these copies (or unlocks the item), when above the current one. */
  townHall?: number;
}

export interface ItemPlan {
  item: Upgradable;
  category: Category;
  /** Highest level allowed at the target Town Hall. */
  maxLevel: number;
  /** Supercharges each copy can take at the target Town Hall, on top of `maxLevel`. */
  maxSupercharge: number;
  /** Copies the village has or may build by the target Town Hall; level 0 is not built yet. */
  copies: ItemCopies[];
  remaining: Totals;
}

export interface PlannedTask extends MagicTask {
  key: string;
  name: string;
  category: Category;
  /** One copy of an item; its levels share this so they can be drawn as one run. */
  copy: string;
  /** The level this task reaches; a supercharge keeps the copy's level. */
  level: number;
  /** The supercharge this task reaches, for a supercharge. */
  supercharge?: number;
  /** The Town Hall this upgrade needs. */
  townHall: number;
}

export interface TownHallStep {
  level: number;
  /** Absent when the upgrade can't be scheduled, e.g. it is never affordable. */
  startSeconds?: number;
  endSeconds?: number;
}

export interface RushCheck {
  /** The Town Hall the village is measured against: the one below its own. */
  townHallLevel: number;
  categories: Record<Category, { done: number; total: number }>;
  /** Share of that Town Hall's max still missing, from 0 to 1, walls and equipment left out. */
  rushed: number;
  /** Items with copies below that Town Hall's max. */
  items: Array<{
    item: Upgradable;
    category: Category;
    maxLevel: number;
    lowestLevel: number;
    copiesBelow: number;
  }>;
}

export interface Plan {
  /** The village planned: the home village or the Builder Base, whose hall is the Builder Hall. */
  village: Village;
  /** The village's hall level: its Town Hall, or on the Builder Base its Builder Hall. */
  townHallLevel: number;
  targetTownHall: number;
  /** Lowest target: the current Town Hall, or the next one when its upgrade is underway. */
  minTargetTownHall: number;
  /** Highest Town Hall in the game data. */
  maxTownHall: number;
  strategy: Strategy;
  items: ItemPlan[];
  categories: Record<Category, Totals>;
  builders: number;
  schedule: Schedule<PlannedTask>;
  /** Town Hall upgrades in the schedule, lowest first. */
  townHalls: TownHallStep[];
  rush: RushCheck | null;
  /** Whether the game data knows potion strengths; without them, potions are ignored. */
  potionsKnown: boolean;
  /** Export ids missing from the game data, e.g. items newer than the bundle. */
  unknownIds: number[];
  /** What the village's storages and Town Hall hold now. Budgeted savings never exceed it. */
  storageCapacity: ResourceTotals;
  /** Upgrades a Book or Hammer does, longest first. */
  magicItemsUsed: PlannedTask[];
  /** The village's helpers that speed up builders or research, whether or not the plan uses them. */
  helpers: PlanHelper[];
  /**
   * The Builder Base's Clock Tower, whether or not the plan uses its free boost; null at home and
   * before it is built.
   */
  clockTower: PlanClockTower | null;
  /** The boosts the plan counts on, soonest first, up to when each pool's work is done. */
  boosts: PlanBoost[];
}

/** A Builder Base's Clock Tower, and what its free boost does for the plan. */
export interface PlanClockTower {
  level: number;
  /** How fast the builders and Star Laboratory work while it boosts. */
  factor: number;
  /** How long each free boost lasts, and the rest after it. */
  boostSeconds: number;
  cooldownSeconds: number;
  /** Seconds until the next free boost, from the export. */
  readyInSeconds: number;
}

/** What makes a pool work faster for a while. */
export type BoostSource = "potion" | "helper" | "clockTower" | "clockTowerPotion";

/**
 * A stretch of the plan in which a pool works `factor` times as fast: every worker, or only
 * `worker` (a helper). Back-to-back stretches from one source are one, with `count` of them.
 */
export interface PlanBoost {
  source: BoostSource;
  /** The helper's name, for a helper. */
  name?: string;
  pool: Pool;
  worker?: number;
  startSeconds: number;
  durationSeconds: number;
  factor: number;
  count: number;
}

/** A helper the Town Hall allows, and what it does for the plan. */
export interface PlanHelper {
  /** Its id in the game data, the key of `PlanOptions.helperLevels`. */
  id: number;
  name: string;
  /** The level the plan uses: the one chosen, else the export's; 0 when it has none. */
  level: number;
  /** The level in the village export; 0 when the export doesn't have it. */
  exportLevel: number;
  /** The highest level the current Town Hall allows. */
  maxLevel: number;
  pool: Pool;
  /** Upgrade time it takes off each day it works; 0 at level 0. */
  secondsPerDay: number;
}

export interface PlanOptions {
  /**
   * The village to plan; the home village unless set. The Builder Base is planned the same way,
   * with its Builder Hall for the Town Hall and the Star Laboratory for the Laboratory. Potions,
   * helpers, Books and Hammers work at home only, so they're left out of its plan.
   */
  village?: Village;
  /** Number of builders; defaults to the village's (see `buildersOf`). */
  builders?: number;
  /** Plan up to this Town Hall; defaults to the current one. */
  targetTownHall?: number;
  strategy?: Strategy;
  /** Share of upgrade time taken off new upgrades, e.g. 0.2 for a Gold Pass 20% boost. */
  timeReduction?: Partial<Record<Pool, number>>;
  /** Potions to drink one after another from now, per pool. */
  potions?: Partial<Record<Pool, number>>;
  /** Resources to budget: in storage now, and earned per day. Others are treated as free. */
  budget?: Partial<Record<Resource, { stored: number; perDay: number }>>;
  /** Books and Hammers to spend; each goes to the longest upgrade it can do. */
  magicItems?: Partial<Record<MagicItem, number>>;
  /** Put the village's helpers to work every day they can; on unless set to false. */
  helpers?: boolean;
  /**
   * Helper levels by helper id, in place of the export's (0 for none); capped at what the current
   * Town Hall allows.
   */
  helperLevels?: Readonly<Record<number, number>>;
  /** Builder Base: use the Clock Tower's free boost each time it's ready; on unless false. */
  clockTower?: boolean;
  /** Builder Base: Clock Tower Potions to drink one after another from now. */
  clockTowerPotions?: number;
}

export class PlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlanError";
  }
}

const BUILDERS_HUT = "builders-hut";
const DAY = 86_400;
/** How far ahead helpers and the Clock Tower are scheduled: longer than any plan. */
const BOOST_HORIZON_SECONDS = 25 * 365 * DAY;
/** Town Hall upgrades go first whenever they can start. */
const TOWN_HALL_PRIORITY = Number.MAX_SAFE_INTEGER;

/** The planner group an item belongs to. */
export function categoryOf(item: Upgradable): Category {
  switch (item.kind) {
    case "building":
      return isWall(item) ? "walls" : "buildings";
    case "trap":
      return "traps";
    case "hero":
      return "heroes";
    case "troop":
    case "spell":
      return "research";
    case "pet":
      return "pets";
    case "equipment":
      return "equipment";
    case "guardian":
      return "guardians";
  }
}

/** The worker a category's upgrades occupy. */
export const poolOf = (category: Category): Pool =>
  category === "research" ? "lab" : category === "pets" ? "petHouse" : "builder";

/** Walls and equipment upgrade instantly, so they never occupy a worker. */
const isScheduled = (category: Category) => category !== "walls" && category !== "equipment";

const isPlaced = (item: Upgradable) => item.kind === "building" || item.kind === "trap";

/** Buildings bought with gems alone, such as Boto's Shack: players buy them if they choose to. */
const boughtWithGems = (item: Upgradable) => {
  const cost = item.levels[0]?.cost ?? [];
  return cost.length > 0 && cost.every((c) => c.resource === "gems");
};

const emptyTotals = (): Totals => ({
  cost: {},
  either: [],
  durationSeconds: 0,
  upgrades: 0,
  done: 0,
  total: 0,
});

function mergeTotals(into: Totals, from: Totals) {
  for (const [resource, amount] of Object.entries(from.cost) as [Resource, number][]) {
    into.cost[resource] = (into.cost[resource] ?? 0) + amount;
  }
  for (const part of from.either) addEither(into.either, part);
  into.durationSeconds += from.durationSeconds;
  into.upgrades += from.upgrades;
  into.done += from.done;
  into.total += from.total;
}

/** Upgrade time, or for instant upgrades (walls, equipment) the total amount paid. */
const weight = (level: UpgradeLevel) =>
  level.durationSeconds || level.cost.reduce((sum, c) => sum + c.amount, 0);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** What a building holds at a level (level 0, not built, holds nothing). */
const storageAt = (item: Upgradable, level: number): ResourceTotals =>
  item.levels.find((l) => l.level === level)?.storage ?? {};

/** Storage a building gains by going up from `level - 1` to `level`. */
function storageGain(item: Upgradable, level: number): { resource: Resource; amount: number }[] {
  const before = storageAt(item, level - 1);
  return (Object.entries(storageAt(item, level)) as [Resource, number][])
    .map(([resource, amount]) => ({ resource, amount: amount - (before[resource] ?? 0) }))
    .filter((gain) => gain.amount > 0);
}

/** The highest level whose hall requirement the Town Hall meets, or 0. */
export function maxLevelAt(item: Upgradable, townHallLevel: number): number {
  let max = 0;
  for (const level of item.levels) if (level.hallLevel <= townHallLevel) max = level.level;
  return max;
}

/** The village's Town Hall level, or 0 when the export has none. */
export const townHallLevelOf = (bundle: GameDataBundle, village: VillageExport): number =>
  hallLevelOf(bundle, village, "home");

/**
 * Copies of a placed item allowed at a Town Hall, less those already merged into the village's
 * merged buildings (see `copiesAllowed`). `mergedHall` is the hall that may have merged some.
 */
const countAt = (
  bundle: GameDataBundle,
  owned: ReadonlyMap<number, VillageExportItem[]>,
  item: Upgradable,
  townHallLevel: number,
  fallback: number,
  mergedHall = townHallLevel,
) =>
  copiesAllowed(
    bundle,
    item,
    townHallLevel,
    (into) => (owned.get(into.id) ?? []).reduce((sum, e) => sum + (e.cnt ?? 1), 0),
    mergedHall,
  ) ?? fallback;

/** How many copies of a building the upgrades up to a target hall merge into others. */
function mergedByPlan(
  bundle: GameDataBundle,
  owned: ReadonlyMap<number, VillageExportItem[]>,
  item: Upgradable,
  townHallLevel: number,
  targetTownHall: number,
): number {
  return mergeUsesOf(bundle, item.id).reduce((sum, { into, intoLevel, count }) => {
    if (isHall(into)) {
      return sum + (intoLevel > townHallLevel && intoLevel <= targetTownHall ? count : 0);
    }
    const have = (owned.get(into.id) ?? []).reduce((n, e) => n + (e.cnt ?? 1), 0);
    return sum + count * Math.max(0, countAt(bundle, owned, into, targetTownHall, have) - have);
  }, 0);
}

/** One copy of a building as the plan takes it on, for the merges that need it. */
interface MergeSource {
  level: number;
  /** The upgrade it's on now; it can be merged once that's done. */
  underway?: string;
  /** The planned upgrades to each level, and the hall each waits for. */
  steps: Map<number, { task: string; townHall: number }>;
}

/**
 * Everything left to do in a village up to a target Town Hall: what to upgrade, what it costs,
 * how far along each category is, how rushed the village is, and one schedule for the builders,
 * Laboratory and Pet House together.
 *
 * Assumptions, until checked against more real exports:
 * - `lvl` is the level an item has now; with a `timer`, the upgrade to `lvl + 1` is underway
 *   (already paid) and finishes in `timer` seconds.
 * - Troops, spells, heroes, pets, equipment and guardians the export doesn't list aren't unlocked
 *   yet. Ones that a higher Town Hall unlocks are planned from that Town Hall, at level 1.
 *   Guardian upgrades take a builder, like heroes.
 * - Each upgrade waits for the Town Hall it needs and, for research, pets and heroes, for the
 *   Laboratory, Pet House or Hero Hall level behind it. The builder count stays the same at every
 *   Town Hall (extra Builder's Huts are bought with gems).
 * - Books and Hammers go to the longest upgrades they can do (see `applyMagicItems`). Remaining
 *   totals still count the time and cost they save.
 * - Potions are drunk from now, when every worker is busy. Budgeted savings stop at what the
 *   storages and Town Hall hold, which grows as their upgrades finish; loot kept in the Clan
 *   Castle treasury isn't counted.
 * - On the Builder Base (`village: "builderBase"`) the Builder Hall stands in for the Town Hall
 *   and the Star Laboratory for the Laboratory. O.T.T.O's Outpost, which comes with the second
 *   stage, is planned from the Builder Hall that unlocks it; the builder count still stays as the
 *   export has it (O.T.T.O joins the Master Builder once the Outpost stands).
 * - The Builder Base's Clock Tower boosts at its current level, every time it's ready again: a
 *   boost, then its whole cooldown. It speeds up the builders and the Star Laboratory alike.
 */
export function planVillage(
  bundle: GameDataBundle,
  village: VillageExport,
  options: PlanOptions = {},
): Plan {
  const which = options.village ?? "home";
  const home = which === "home";
  const byId = new Map(bundle.items.map((item) => [item.id, item]));
  const owned = new Map<number, VillageExportItem[]>();
  const unknownIds = new Set<number>();
  for (const list of EXPORT_LISTS[which]) {
    for (const entry of village[list]) {
      const item = byId.get(entry.data);
      if (!item) unknownIds.add(entry.data);
      else if (item.village === which) owned.set(item.id, [...(owned.get(item.id) ?? []), entry]);
    }
  }

  const townHallItem = hallOf(bundle, which);
  const townHallEntry = ((townHallItem && owned.get(townHallItem.id)) ?? []).toSorted(
    (a, b) => (b.lvl ?? 0) - (a.lvl ?? 0),
  )[0];
  const townHallLevel = townHallEntry?.lvl ?? 0;
  if (!townHallItem || townHallLevel < 1) {
    throw new PlanError(
      home ? "The export has no Town Hall." : "The export has no Builder Base: unlock it first.",
    );
  }
  const hallKey = townHallItem.key;
  const maxTownHall = Math.max(...townHallItem.levels.map((l) => l.level));
  // A Town Hall upgrade underway is paid for, so the plan reaches at least the next one.
  const townHallUpgrading = Boolean(townHallEntry?.timer) && townHallLevel < maxTownHall;
  const minTarget = townHallLevel + (townHallUpgrading ? 1 : 0);
  const targetTownHall = clamp(
    Math.floor(options.targetTownHall ?? minTarget),
    minTarget,
    Math.max(minTarget, maxTownHall),
  );
  const strategy = options.strategy ?? "max";

  const reduction = (pool: Pool) => clamp(options.timeReduction?.[pool] ?? 0, 0, 0.9);
  const workTime = (level: UpgradeLevel, pool: Pool) =>
    Math.round(level.durationSeconds * (1 - reduction(pool)));
  const townHallTaskId = (level: number) => `${hallKey}:${level}`;

  const categories = Object.fromEntries(CATEGORIES.map((c) => [c, emptyTotals()])) as Record<
    Category,
    Totals
  >;
  const items: ItemPlan[] = [];
  const tasks: PlannedTask[] = [];
  /** Builder tasks by the Town Hall they need, for the `max` strategy. */
  const builderTasksByHall = new Map<number, string[]>();
  /** The first task to bring a building to a level, by `<item id>:<level>`. */
  const reaches = new Map<string, string>();
  /** Tasks that need a building level, for the dependencies added once every task exists. */
  const needs: { task: PlannedTask; id: number; level: number }[] = [];
  /** Tasks that merge other buildings, and each building's copies, to say which copies they wait for. */
  const merging: { task: PlannedTask; id: number; level: number; count: number }[] = [];
  const mergeSources = new Map<number, MergeSource[]>();
  /** Each building's highest level now (upgrades underway not counted). */
  const builtLevel = new Map<number, number>();
  for (const [id, entries] of owned) {
    builtLevel.set(id, Math.max(0, ...entries.map((e) => e.lvl ?? 0)));
  }
  const reached = (item: Upgradable, level: number, task: string) => {
    const key = `${item.id}:${level}`;
    if (!reaches.has(key)) reaches.set(key, task);
  };

  for (const item of bundle.items) {
    if (item.village !== which) continue;
    const isTownHall = item.id === townHallItem.id;
    if (isTownHall && targetTownHall === townHallLevel) continue;

    const entries = isTownHall && townHallEntry ? [townHallEntry] : (owned.get(item.id) ?? []);
    const maxLevel = isTownHall ? targetTownHall : maxLevelAt(item, targetTownHall);
    const copies: ItemCopies[] = entries.map((e) => ({
      level: e.lvl ?? 0,
      count: isTownHall ? 1 : (e.cnt ?? 1),
      ...(e.timer ? { inProgressSeconds: e.timer } : {}),
      ...(e.supercharge ? { supercharge: e.supercharge } : {}),
      ...(isSupercharging(item, e, townHallLevel) ? { supercharging: true as const } : {}),
    }));
    // Supercharges go on top of the max level at the target Town Hall. A new level clears them, so
    // they're planned at the target only, after its Town Hall.
    const supercharges =
      maxLevel > 0 ? (item.supercharges ?? []).filter((s) => s.hallLevel <= targetTownHall) : [];

    if (isPlaced(item) && !isTownHall && !item.countByHall && item.stage && copies.length === 0) {
      // A stage's own building, such as O.T.T.O's Outpost, stands once its hall unlocks the stage.
      const first = item.levels[0];
      const unlock = first?.hallLevel ?? Number.POSITIVE_INFINITY;
      if (first && unlock <= targetTownHall) {
        copies.push({
          level: first.level,
          count: 1,
          ...(unlock > townHallLevel ? { townHall: unlock } : {}),
        });
      }
    } else if (isPlaced(item) && !isTownHall && !boughtWithGems(item)) {
      // New copies, each from the Town Hall that allows it.
      let have = copies.reduce((sum, c) => sum + c.count, 0);
      for (let hall = townHallLevel; hall <= targetTownHall; hall++) {
        const allowed = countAt(bundle, owned, item, hall, have);
        if (allowed > have && maxLevelAt(item, hall) > 0) {
          copies.push({
            level: 0,
            count: allowed - have,
            ...(hall > townHallLevel ? { townHall: hall } : {}),
          });
          have = allowed;
        }
      }
    } else if (!isPlaced(item) && entries.length === 0) {
      // Not unlocked: plan it only if a higher Town Hall in range unlocks it.
      const first = item.levels[0];
      const unlock = first?.hallLevel ?? Number.POSITIVE_INFINITY;
      if (first && unlock > townHallLevel && unlock <= targetTownHall) {
        copies.push({ level: first.level, count: 1, townHall: unlock });
      }
    }
    if (copies.length === 0 || (maxLevel === 0 && copies.every((c) => c.level === 0))) continue;

    // Copies the plan merges into other buildings don't last to be supercharged. Those without
    // supercharges go first.
    const superCopies = copies.map((c) => c.count);
    if (supercharges.length > 0) {
      const chargesOf = (i: number) =>
        (copies[i]?.supercharge ?? 0) + (copies[i]?.supercharging ? 1 : 0);
      let merged = mergedByPlan(bundle, owned, item, townHallLevel, targetTownHall);
      for (const i of [...copies.keys()].sort((a, b) => chargesOf(a) - chargesOf(b))) {
        const taken = Math.min(merged, superCopies[i] ?? 0);
        superCopies[i] = (superCopies[i] ?? 0) - taken;
        merged -= taken;
      }
    }

    const category = categoryOf(item);
    const pool = poolOf(category);
    const remaining = emptyTotals();
    copies.forEach((copy, index) => {
      const superCount = superCopies[index] ?? 0;
      // An upgrade underway is paid for: plan from the level it is heading to.
      const from = copy.inProgressSeconds && !copy.supercharging ? copy.level + 1 : copy.level;
      // A copy keeps its supercharges only if it gets no new level first.
      const charged =
        from === maxLevel ? (copy.supercharge ?? 0) + (copy.supercharging ? 1 : 0) : 0;
      const superTodo = supercharges.filter((s) => s.level > charged);
      for (const s of supercharges) {
        remaining.total += weight(s) * superCount;
        if (s.level <= charged) remaining.done += weight(s) * superCount;
      }
      for (const s of superTodo) {
        addLevelCost(remaining, s, superCount);
        remaining.durationSeconds += workTime(s, pool) * superCount;
        remaining.upgrades += superCount;
      }
      const levels = item.levels.filter((l) => l.level <= maxLevel);
      const todo = levels.filter((l) => l.level > from);
      for (const level of levels) {
        remaining.total += weight(level) * copy.count;
        if (level.level <= from) remaining.done += weight(level) * copy.count;
      }
      for (const level of todo) {
        addLevelCost(remaining, level, copy.count);
        remaining.durationSeconds += workTime(level, pool) * copy.count;
        remaining.upgrades += copy.count;
      }
      if (!isScheduled(category)) return;

      for (let n = 0; n < copy.count; n++) {
        const copyId = isTownHall ? hallKey : `${item.key}:${index}:${n}`;
        const idOf = (level: number) => (isTownHall ? townHallTaskId(level) : `${copyId}:${level}`);
        const base = {
          key: item.key,
          name: item.name,
          kind: item.kind,
          category,
          copy: copyId,
          pool,
        };

        const supers = n < superCount ? superTodo : [];
        const superId = (n: number) => `${copyId}:s${n}`;
        const charging = (copy.supercharge ?? 0) + 1;
        if (copy.inProgressSeconds && copy.supercharging) {
          tasks.push({
            ...base,
            id: superId(charging),
            durationSeconds: copy.inProgressSeconds,
            priority: 0,
            inProgress: true,
            noMagicItems: true,
            level: copy.level,
            supercharge: charging,
            townHall: townHallLevel,
          });
        } else if (copy.inProgressSeconds) {
          if (isPlaced(item)) reached(item, copy.level + 1, idOf(copy.level + 1));
          const gain = storageGain(item, copy.level + 1);
          tasks.push({
            ...base,
            id: idOf(copy.level + 1),
            durationSeconds: copy.inProgressSeconds,
            priority: 0,
            inProgress: true,
            ...(gain.length ? { capacity: gain } : {}),
            level: copy.level + 1,
            townHall: townHallLevel,
          });
        }
        // Longest remaining chain first: the work left from each level to the copy's max.
        let tail = [...todo, ...supers].reduce((sum, level) => sum + workTime(level, pool), 0);
        let previous = !copy.inProgressSeconds
          ? undefined
          : copy.supercharging
            ? superId(charging)
            : idOf(copy.level + 1);
        const source: MergeSource = {
          level: from,
          ...(previous ? { underway: previous } : {}),
          steps: new Map(),
        };
        mergeSources.set(item.id, [...(mergeSources.get(item.id) ?? []), source]);
        for (const level of todo) {
          const townHall = Math.max(level.hallLevel, copy.townHall ?? 0, townHallLevel);
          const after = [
            ...(previous ? [previous] : []),
            ...(!isTownHall && townHall > townHallLevel ? [townHallTaskId(townHall)] : []),
          ];
          const id = idOf(level.level);
          const gain = storageGain(item, level.level);
          const task: PlannedTask = {
            ...base,
            id,
            durationSeconds: workTime(level, pool),
            priority: isTownHall ? TOWN_HALL_PRIORITY : tail,
            after,
            cost: level.cost,
            ...(gain.length ? { capacity: gain } : {}),
            level: level.level,
            townHall: isTownHall ? level.level - 1 : townHall,
          };
          tasks.push(task);
          source.steps.set(level.level, { task: id, townHall });
          if (isPlaced(item)) reached(item, level.level, id);
          if (level.requires) needs.push({ task, ...level.requires });
          for (const merge of level.merges ?? []) merging.push({ task, ...merge });
          if (pool === "builder" && !isTownHall) {
            builderTasksByHall.set(townHall, [...(builderTasksByHall.get(townHall) ?? []), id]);
          }
          tail -= workTime(level, pool);
          previous = id;
        }
        for (const s of supers) {
          const id = superId(s.level);
          tasks.push({
            ...base,
            id,
            durationSeconds: workTime(s, pool),
            priority: tail,
            after: [
              ...(previous ? [previous] : []),
              ...(targetTownHall > townHallLevel ? [townHallTaskId(targetTownHall)] : []),
            ],
            cost: s.cost,
            noMagicItems: true,
            level: maxLevel,
            supercharge: s.level,
            townHall: targetTownHall,
          });
          tail -= workTime(s, pool);
          previous = id;
        }
      }
    });

    mergeTotals(categories[category], remaining);
    items.push({
      item,
      category,
      maxLevel,
      maxSupercharge: superCopies.some((n) => n > 0) ? supercharges.length : 0,
      copies,
      remaining,
    });
  }

  // Research, pets and heroes wait for the building level they need, unless it is built already.
  // A level no planned upgrade reaches is left to the Town Hall it needs.
  for (const { task, id, level } of needs) {
    if ((builtLevel.get(id) ?? 0) >= level) continue;
    const upgrade = reaches.get(`${id}:${level}`);
    if (upgrade) task.after = [...(task.after ?? []), upgrade];
  }

  // A merge waits for each building it takes to reach the level it needs, the furthest along
  // first. No two merges take the same one, and none waits for a copy from a later hall.
  for (const { task, id, level, count } of merging.toSorted(
    (a, b) => a.task.townHall - b.task.townHall,
  )) {
    const sources = mergeSources.get(id) ?? [];
    const ready = sources
      .filter(
        (s) => s.level >= level || (s.steps.get(level)?.townHall ?? Infinity) <= task.townHall,
      )
      .toSorted((a, b) => b.level - a.level || (a.underway ? 1 : 0) - (b.underway ? 1 : 0))
      .slice(0, count);
    for (const source of ready) {
      sources.splice(sources.indexOf(source), 1);
      const last = source.level >= level ? source.underway : source.steps.get(level)?.task;
      if (last) task.after = [...(task.after ?? []), last];
    }
  }

  if (strategy === "max") {
    // Each Town Hall upgrade waits for every builder upgrade the Town Hall before it allows.
    for (const task of tasks) {
      if (task.key !== hallKey || task.inProgress) continue;
      task.after = [...(task.after ?? []), ...(builderTasksByHall.get(task.level - 1) ?? [])];
    }
  }

  const builders = options.builders ?? buildersOf(bundle, village, which);

  // Potions are the home village's; the Builder Base's Clock Tower isn't planned yet.
  const boosts = home ? bundle.boosts : undefined;
  const boostOf = {
    builder: boosts?.builders,
    lab: boosts?.laboratory,
    petHouse: boosts?.petHouse,
  };
  const speedups: Partial<Record<Pool, Speedup[]>> = {};
  const boostsUsed: PlanBoost[] = [];
  const use = (
    pool: Pool,
    stints: readonly Speedup[],
    source: BoostSource,
    name?: string,
  ): void => {
    if (stints.length === 0) return;
    speedups[pool] = [...(speedups[pool] ?? []), ...stints];
    for (const stint of stints) {
      const last = boostsUsed.at(-1);
      if (
        last &&
        last.source === source &&
        last.pool === pool &&
        last.worker === stint.worker &&
        last.factor === stint.factor &&
        last.startSeconds + last.durationSeconds === stint.startSeconds
      ) {
        last.durationSeconds += stint.durationSeconds;
        last.count += 1;
        continue;
      }
      boostsUsed.push({
        source,
        ...(name ? { name } : {}),
        pool,
        ...(stint.worker === undefined ? {} : { worker: stint.worker }),
        startSeconds: stint.startSeconds,
        durationSeconds: stint.durationSeconds,
        factor: stint.factor,
        count: 1,
      });
    }
  };
  for (const pool of POOLS) {
    const boost = boostOf[pool];
    const count = Math.max(0, Math.floor(options.potions?.[pool] ?? 0));
    if (!boost || count === 0) continue;
    const stints = Array.from({ length: count }, (_, i) => ({
      startSeconds: i * boost.durationSeconds,
      durationSeconds: boost.durationSeconds,
      factor: boost.factor,
    }));
    use(pool, stints, "potion");
  }

  // Helpers work a stint, rest, and work again, from when the export says they can. The Builder's
  // Apprentice is put on the first builder: any busy builder gains as much.
  const helpers: PlanHelper[] = [];
  for (const helper of home ? (bundle.helpers ?? []) : []) {
    const maxLevel = helper.levels.findLast((l) => l.hallLevel <= townHallLevel)?.level ?? 0;
    if (maxLevel === 0) continue;
    const entry = village.helpers.find((h) => h.data === helper.id);
    const exportLevel = clamp(entry?.lvl ?? 0, 0, maxLevel);
    const chosen = options.helperLevels?.[helper.id];
    const wanted = chosen === undefined ? exportLevel : clamp(Math.floor(chosen), 0, maxLevel);
    const level = helper.levels.findLast((l) => l.level <= wanted);
    const pool: Pool = helper.helps === "builder" ? "builder" : "lab";
    helpers.push({
      id: helper.id,
      name: helper.name,
      level: level?.level ?? 0,
      exportLevel,
      maxLevel,
      pool,
      secondsPerDay: level ? level.multiplier * level.workSeconds : 0,
    });
    if (!level || options.helpers === false) continue;
    const period = level.workSeconds + helper.cooldownSeconds;
    const first = clamp(entry?.helper_cooldown ?? 0, 0, period);
    const stints = Array.from({ length: Math.floor(BOOST_HORIZON_SECONDS / period) }, (_, i) => ({
      startSeconds: first + i * period,
      durationSeconds: level.workSeconds,
      factor: 1 + level.multiplier,
      worker: 0,
    }));
    use(pool, stints, "helper", helper.name);
  }

  // On the Builder Base, the Clock Tower runs the builders and Star Laboratory faster: potions from
  // now, then each free boost as soon as it's ready, a boost and its rest at a time. The game adds
  // a potion's time to a boost, so free boosts wait for the potions to run out. Potions boost the
  // Clock Tower, so they need it built.
  let clockTower: PlanClockTower | null = null;
  const tower = home ? undefined : bundle.clockTower;
  const towerItem = bundle.items.find((i) => i.key === "clock-tower-bb");
  const towerLevel = towerItem
    ? Math.max(0, ...(owned.get(towerItem.id) ?? []).map((e) => e.lvl ?? 0))
    : 0;
  if (tower && towerLevel > 0) {
    const potions = Math.max(0, Math.floor(options.clockTowerPotions ?? 0));
    const drunk: Speedup[] = Array.from({ length: potions }, (_, i) => ({
      startSeconds: i * tower.potionSeconds,
      durationSeconds: tower.potionSeconds,
      factor: tower.factor,
    }));
    const boostSeconds =
      tower.durationSecondsByLevel[Math.min(towerLevel, tower.durationSecondsByLevel.length) - 1];
    if (boostSeconds) {
      const period = boostSeconds + tower.cooldownSeconds;
      const readyIn = clamp(village.boosts?.clocktower_cooldown ?? 0, 0, period);
      clockTower = {
        level: towerLevel,
        factor: tower.factor,
        boostSeconds,
        cooldownSeconds: tower.cooldownSeconds,
        readyInSeconds: readyIn,
      };
      if (options.clockTower !== false) {
        const first = Math.max(readyIn, potions * tower.potionSeconds);
        const stints: Speedup[] = [];
        const count = Math.floor((BOOST_HORIZON_SECONDS - first) / period);
        for (let i = 0; i < count; i++) {
          stints.push({
            startSeconds: first + i * period,
            durationSeconds: boostSeconds,
            factor: tower.factor,
          });
        }
        for (const pool of ["builder", "lab"] as const) use(pool, stints, "clockTower");
      }
    }
    for (const pool of ["builder", "lab"] as const) use(pool, drunk, "clockTowerPotion");
  }

  // What the storages hold now; upgrades underway add theirs when they finish.
  const storageCapacity: ResourceTotals = {};
  for (const [id, entries] of owned) {
    const item = byId.get(id);
    if (!item || !isPlaced(item)) continue;
    for (const entry of entries) {
      const held = storageAt(item, entry.lvl ?? 0);
      for (const [resource, amount] of Object.entries(held) as [Resource, number][]) {
        storageCapacity[resource] = (storageCapacity[resource] ?? 0) + amount * (entry.cnt ?? 1);
      }
    }
  }

  const budget: ScheduleOptions["budget"] = {};
  for (const [resource, account] of Object.entries(options.budget ?? {}) as [
    Resource,
    { stored: number; perDay: number },
  ][]) {
    const capacity = storageCapacity[resource];
    budget[resource] = {
      stored: Math.max(0, account.stored),
      perSecond: Math.max(0, account.perDay) / DAY,
      ...(capacity ? { capacity } : {}),
    };
  }

  const magicItemsUsed = applyMagicItems(tasks, home ? (options.magicItems ?? {}) : {});
  const schedule = scheduleUpgrades(tasks, {
    workers: { builder: builders, lab: 1, petHouse: 1 },
    speedups,
    budget,
  });

  const scheduledTownHalls = new Map(
    schedule.pools.builder.workers
      .flatMap((w) => w.upgrades)
      .filter((u) => u.key === hallKey)
      .map((u) => [u.level, u]),
  );
  const townHalls: TownHallStep[] = [];
  for (let level = townHallLevel + 1; level <= targetTownHall; level++) {
    const upgrade = scheduledTownHalls.get(level);
    townHalls.push(
      upgrade
        ? { level, startSeconds: upgrade.startSeconds, endSeconds: upgrade.endSeconds }
        : { level },
    );
  }

  return {
    village: which,
    townHallLevel,
    targetTownHall,
    minTargetTownHall: minTarget,
    maxTownHall,
    strategy,
    items,
    categories,
    builders,
    schedule,
    townHalls,
    rush: home ? rushCheck(bundle, owned, townHallLevel) : null,
    potionsKnown: Boolean(boosts),
    unknownIds: [...unknownIds].sort((a, b) => a - b),
    storageCapacity,
    magicItemsUsed,
    helpers,
    clockTower,
    boosts: boostsUsed
      .filter((b) => b.startSeconds < schedule.pools[b.pool].makespanSeconds)
      .sort((a, b) => a.startSeconds - b.startSeconds),
  };
}

/**
 * How far a village is from maxing the Town Hall below its own, the usual measure of a rushed
 * base. Upgrades underway count as done; research items the export doesn't list are left out.
 */
function rushCheck(
  bundle: GameDataBundle,
  owned: ReadonlyMap<number, VillageExportItem[]>,
  townHallLevel: number,
): RushCheck | null {
  const hall = townHallLevel - 1;
  if (hall < 1) return null;
  const categories = Object.fromEntries(
    CATEGORIES.map((c) => [c, { done: 0, total: 0 }]),
  ) as Record<Category, { done: number; total: number }>;
  const items: RushCheck["items"] = [];

  for (const item of bundle.items) {
    // Builder's Huts are bought with gems, so missing ones don't make a base rushed.
    if (item.village !== "home" || isHall(item) || item.key === BUILDERS_HUT) continue;
    const entries = owned.get(item.id) ?? [];
    if (!isPlaced(item) && entries.length === 0) continue;
    const maxLevel = maxLevelAt(item, hall);
    if (maxLevel === 0) continue;

    // The highest copies count first; missing ones are level 0.
    const levels = entries
      .flatMap((e) => Array<number>(e.cnt ?? 1).fill((e.lvl ?? 0) + (e.timer ? 1 : 0)))
      .sort((a, b) => b - a);
    // What the village's own hall has merged is gone, though the hall below still counts it.
    const needed = isPlaced(item)
      ? countAt(bundle, owned, item, hall, levels.length, townHallLevel)
      : 1;
    const copies = Array.from({ length: needed }, (_, i) => levels[i] ?? 0);
    if (copies.length === 0) continue;

    const category = categoryOf(item);
    const allowed = item.levels.filter((l) => l.level <= maxLevel);
    for (const level of copies) {
      for (const l of allowed) {
        categories[category].total += weight(l);
        if (l.level <= level) categories[category].done += weight(l);
      }
    }
    const below = copies.filter((level) => level < maxLevel);
    if (below.length > 0) {
      items.push({
        item,
        category,
        maxLevel,
        lowestLevel: Math.min(...below),
        copiesBelow: below.length,
      });
    }
  }

  let done = 0;
  let total = 0;
  for (const category of CATEGORIES) {
    if (RUSH_EXCLUDED.has(category)) continue;
    done += categories[category].done;
    total += categories[category].total;
  }
  return { townHallLevel: hall, categories, rushed: total > 0 ? 1 - done / total : 0, items };
}

/** The units of a player profile a rush is measured on, as `profileProgress` reads them. */
export interface RushProfile {
  townHallLevel: number;
  units: readonly { name: string; level: number; village: string }[];
}

const PROFILE_KINDS: ReadonlySet<string> = new Set(["hero", "troop", "spell", "pet"]);

/**
 * The rush check for a player profile from the official API: heroes, research and pets against
 * the max of the Town Hall below theirs, weighted by upgrade time like a village's. Units the
 * profile doesn't list aren't unlocked yet and count as level 0.
 */
export function profileRush(bundle: GameDataBundle, profile: RushProfile): RushCheck | null {
  const hall = profile.townHallLevel - 1;
  if (hall < 1) return null;
  const levels = new Map(
    profile.units.filter((u) => u.village === "home").map((u) => [u.name, u.level]),
  );
  const categories = Object.fromEntries(
    CATEGORIES.map((c) => [c, { done: 0, total: 0 }]),
  ) as Record<Category, { done: number; total: number }>;
  const items: RushCheck["items"] = [];
  for (const item of bundle.items) {
    if (item.village !== "home" || !PROFILE_KINDS.has(item.kind)) continue;
    const maxLevel = maxLevelAt(item, hall);
    if (maxLevel === 0) continue;
    const level = levels.get(item.name) ?? 0;
    const category = categoryOf(item);
    for (const l of item.levels) {
      if (l.level > maxLevel) continue;
      categories[category].total += weight(l);
      if (l.level <= level) categories[category].done += weight(l);
    }
    if (level < maxLevel) {
      items.push({ item, category, maxLevel, lowestLevel: level, copiesBelow: 1 });
    }
  }
  let done = 0;
  let total = 0;
  for (const category of CATEGORIES) {
    done += categories[category].done;
    total += categories[category].total;
  }
  return { townHallLevel: hall, categories, rushed: total > 0 ? 1 - done / total : 0, items };
}

/** Totals across several categories. */
export function sumTotals(plan: Plan, categories: readonly Category[] = CATEGORIES): Totals {
  const sum = emptyTotals();
  for (const category of categories) mergeTotals(sum, plan.categories[category]);
  return sum;
}
