import type { GameDataBundle, Resource, Upgradable, UpgradeLevel } from "@cocoon/game-data";
import { type Schedule, scheduleUpgrades } from "./scheduler";
import type { VillageExport, VillageExportItem } from "./villageExport";

/** How the planner groups items; each group is worked on by one kind of worker. */
export type Category =
  "buildings" | "walls" | "traps" | "heroes" | "research" | "pets" | "equipment";

export const CATEGORIES: readonly Category[] = [
  "buildings",
  "traps",
  "heroes",
  "walls",
  "research",
  "pets",
  "equipment",
];

/** Categories whose upgrades occupy a builder. Walls are instant, so they never do. */
export const BUILDER_CATEGORIES: readonly Category[] = ["buildings", "traps", "heroes"];

export type ResourceTotals = Partial<Record<Resource, number>>;

export interface Totals {
  cost: ResourceTotals;
  /** Sum of every remaining upgrade's time: worker-time, not calendar time. */
  durationSeconds: number;
  /** Remaining level-ups, counting each copy of an item. */
  upgrades: number;
  /** Progress weights: upgrade time, or cost where upgrades are instant. */
  done: number;
  total: number;
}

export interface ItemPlan {
  item: Upgradable;
  category: Category;
  /** Highest level allowed at the village's Town Hall. */
  maxLevel: number;
  /** Copies the village has or may build at its Town Hall; 0-level copies are not built yet. */
  copies: Array<{ level: number; count: number; inProgressSeconds?: number }>;
  remaining: Totals;
}

export interface PlannedTask {
  id: string;
  durationSeconds: number;
  key: string;
  name: string;
  category: Category;
  fromLevel: number;
  toLevel: number;
}

export interface Plan {
  townHallLevel: number;
  items: ItemPlan[];
  categories: Record<Category, Totals>;
  builders: { count: number; schedule: Schedule<PlannedTask> };
  lab: Schedule<PlannedTask>;
  petHouse: Schedule<PlannedTask>;
  /** Export ids missing from the game data, e.g. items newer than the bundle. */
  unknownIds: number[];
}

export interface PlanOptions {
  /** Number of builders; defaults to the village's Builder's Huts plus B.O.B's Hut. */
  builders?: number;
}

export class PlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlanError";
  }
}

const TOWN_HALL = "town-hall";
const WALL = "wall";
const BUILDERS_HUT = "builders-hut";
const BOBS_HUT = "bobs-hut";

const EXPORT_LISTS = [
  "buildings",
  "traps",
  "units",
  "siege_machines",
  "spells",
  "heroes",
  "pets",
  "equipment",
] as const satisfies readonly (keyof VillageExport)[];

function categoryOf(item: Upgradable): Category {
  switch (item.kind) {
    case "building":
      return item.key === WALL ? "walls" : "buildings";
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
  }
}

const emptyTotals = (): Totals => ({
  cost: {},
  durationSeconds: 0,
  upgrades: 0,
  done: 0,
  total: 0,
});

function addCost(totals: ResourceTotals, level: UpgradeLevel, times: number) {
  for (const { resource, amount } of level.cost) {
    totals[resource] = (totals[resource] ?? 0) + amount * times;
  }
}

function mergeTotals(into: Totals, from: Totals) {
  for (const [resource, amount] of Object.entries(from.cost) as [Resource, number][]) {
    into.cost[resource] = (into.cost[resource] ?? 0) + amount;
  }
  into.durationSeconds += from.durationSeconds;
  into.upgrades += from.upgrades;
  into.done += from.done;
  into.total += from.total;
}

/** Upgrade time, or for instant upgrades (walls, equipment) the total amount paid. */
const weight = (level: UpgradeLevel) =>
  level.durationSeconds || level.cost.reduce((sum, c) => sum + c.amount, 0);

/** The highest level whose hall requirement the Town Hall meets, or 0. */
export function maxLevelAt(item: Upgradable, townHallLevel: number): number {
  let max = 0;
  for (const level of item.levels) if (level.hallLevel <= townHallLevel) max = level.level;
  return max;
}

/**
 * Everything left to do in a village at its current Town Hall: what to upgrade, what it costs,
 * how far along each category is, and a builder, lab and pet house schedule.
 *
 * Assumptions, until checked against more real exports:
 * - `lvl` is the level an item has now; with a `timer`, the upgrade to `lvl + 1` is underway
 *   (already paid) and finishes in `timer` seconds.
 * - Troops, spells, heroes, pets and equipment the export doesn't list aren't unlocked yet.
 * - Planning stops at the current Town Hall: the Town Hall's own upgrade is the next step after.
 */
export function planVillage(
  bundle: GameDataBundle,
  village: VillageExport,
  options: PlanOptions = {},
): Plan {
  const byId = new Map(bundle.items.map((item) => [item.id, item]));
  const owned = new Map<number, VillageExportItem[]>();
  const unknownIds = new Set<number>();
  for (const list of EXPORT_LISTS) {
    for (const entry of village[list]) {
      const item = byId.get(entry.data);
      if (!item) unknownIds.add(entry.data);
      else if (item.village === "home") owned.set(item.id, [...(owned.get(item.id) ?? []), entry]);
    }
  }

  const ownedOf = (key: string) => {
    const item = bundle.items.find((i) => i.key === key && i.village === "home");
    return (item && owned.get(item.id)) ?? [];
  };
  const townHallLevel = Math.max(0, ...ownedOf(TOWN_HALL).map((e) => e.lvl ?? 0));
  if (townHallLevel < 1) throw new PlanError("The export has no Town Hall.");

  const categories = Object.fromEntries(CATEGORIES.map((c) => [c, emptyTotals()])) as Record<
    Category,
    Totals
  >;
  const items: ItemPlan[] = [];
  const tasks: Record<"builder" | "lab" | "petHouse", PlannedTask[]> = {
    builder: [],
    lab: [],
    petHouse: [],
  };
  const busy: Record<"builder" | "lab" | "petHouse", number[]> = {
    builder: [],
    lab: [],
    petHouse: [],
  };
  const workerOf = (category: Category) =>
    category === "research" ? "lab" : category === "pets" ? "petHouse" : "builder";

  for (const item of bundle.items) {
    if (item.village !== "home" || item.key === TOWN_HALL) continue;
    const entries = owned.get(item.id) ?? [];
    const placed = item.kind === "building" || item.kind === "trap";
    // Research-style items only count once unlocked, which the export shows by listing them.
    if (!placed && entries.length === 0) continue;

    const maxLevel = maxLevelAt(item, townHallLevel);
    const copies: ItemPlan["copies"] = entries.map((e) => ({
      level: e.lvl ?? 0,
      count: e.cnt ?? 1,
      ...(e.timer ? { inProgressSeconds: e.timer } : {}),
    }));
    if (placed) {
      const have = copies.reduce((sum, c) => sum + c.count, 0);
      const allowed = item.countByHall?.[townHallLevel - 1] ?? have;
      if (allowed > have && maxLevel > 0) copies.push({ level: 0, count: allowed - have });
    }
    if (copies.length === 0 || (maxLevel === 0 && copies.every((c) => c.level === 0))) continue;

    const category = categoryOf(item);
    const remaining = emptyTotals();
    copies.forEach((copy, index) => {
      // An upgrade underway is paid for: plan from the level it is heading to.
      const from = copy.inProgressSeconds ? copy.level + 1 : copy.level;
      const levels = item.levels.filter((l) => l.level <= maxLevel);
      let chainSeconds = 0;
      for (const level of levels) {
        remaining.total += weight(level) * copy.count;
        if (level.level <= from) {
          remaining.done += weight(level) * copy.count;
          continue;
        }
        addCost(remaining.cost, level, copy.count);
        remaining.durationSeconds += level.durationSeconds * copy.count;
        remaining.upgrades += copy.count;
        chainSeconds += level.durationSeconds;
      }

      const worker = workerOf(category);
      if (copy.inProgressSeconds && worker !== "builder") {
        busy[worker].push(copy.inProgressSeconds);
      } else if (copy.inProgressSeconds) {
        busy.builder.push(...Array(copy.count).fill(copy.inProgressSeconds));
      }
      // Each copy's levels must be done in order, so one copy's chain is one task.
      if (chainSeconds > 0 && category !== "walls" && category !== "equipment") {
        for (let n = 0; n < copy.count; n++) {
          tasks[worker].push({
            id: `${item.key}:${index}:${n}`,
            durationSeconds: chainSeconds,
            key: item.key,
            name: item.name,
            category,
            fromLevel: from,
            toLevel: maxLevel,
          });
        }
      }
    });

    mergeTotals(categories[category], remaining);
    items.push({ item, category, maxLevel, copies, remaining });
  }

  const builderCount =
    options.builders ??
    Math.max(
      1,
      ownedOf(BUILDERS_HUT).reduce((sum, e) => sum + (e.cnt ?? 1), 0) +
        (ownedOf(BOBS_HUT).length > 0 ? 1 : 0),
    );
  const schedule = (worker: keyof typeof tasks, workers: number) =>
    scheduleUpgrades(tasks[worker], {
      builders: workers,
      busyUntilSeconds: [...busy[worker]].sort((a, b) => b - a).slice(0, workers),
    });

  return {
    townHallLevel,
    items,
    categories,
    builders: { count: builderCount, schedule: schedule("builder", builderCount) },
    lab: schedule("lab", 1),
    petHouse: schedule("petHouse", 1),
    unknownIds: [...unknownIds].sort((a, b) => a - b),
  };
}

/** Totals across several categories. */
export function sumTotals(plan: Plan, categories: readonly Category[] = CATEGORIES): Totals {
  const sum = emptyTotals();
  for (const category of categories) mergeTotals(sum, plan.categories[category]);
  return sum;
}
