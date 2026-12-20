import type { Resource, Upgradable } from "@cocoon/game-data";
import type { ResourceTotals } from "./planner";
import type { VillageExport } from "./villageExport";

/** What raising walls to a level costs. */
export interface WallCost {
  /** Walls below the target level. */
  walls: number;
  /** Single-level upgrades, counting each wall: also the Wall Rings that would pay for them. */
  upgrades: number;
  /** Upgrades only one resource pays for, by resource. */
  fixed: ResourceTotals;
  /** Upgrades any one of `resources` pays for (gold or elixir), with the amount they total. */
  either: { resources: Resource[]; amount: number }[];
}

/** How many walls are at each level, by level. */
export type WallCounts = ReadonlyMap<number, number>;

/**
 * The cost of raising every wall below `target` to it, one level at a time. From the level where
 * walls take either gold or elixir, that part of the cost is kept apart so a player can split it.
 */
export function wallUpgradeCost(wall: Upgradable, counts: WallCounts, target: number): WallCost {
  const result: WallCost = { walls: 0, upgrades: 0, fixed: {}, either: [] };
  const either = new Map<string, { resources: Resource[]; amount: number }>();
  for (const [from, count] of counts) {
    if (count <= 0 || from >= target) continue;
    result.walls += count;
    for (let level = Math.max(from, 0) + 1; level <= target; level++) {
      const step = wall.levels[level - 1];
      if (!step) throw new RangeError(`${wall.name} has no level ${level}`);
      result.upgrades += count;
      const alternative = step.alternativeCost ?? [];
      for (const cost of step.cost) {
        const other = alternative.find((alt) => alt.amount === cost.amount);
        if (!other || other.resource === cost.resource) {
          result.fixed[cost.resource] = (result.fixed[cost.resource] ?? 0) + cost.amount * count;
          continue;
        }
        const resources = [cost.resource, other.resource];
        const key = resources.join("|");
        const entry = either.get(key) ?? { resources, amount: 0 };
        entry.amount += cost.amount * count;
        either.set(key, entry);
      }
    }
  }
  result.either = [...either.values()];
  return result;
}

/** A village's walls by level, from its export. */
export function wallCountsOf(wall: Upgradable, village: VillageExport): Map<number, number> {
  const counts = new Map<number, number>();
  for (const entry of village.buildings) {
    if (entry.data !== wall.id) continue;
    const level = entry.lvl ?? 0;
    counts.set(level, (counts.get(level) ?? 0) + (entry.cnt ?? 1));
  }
  return counts;
}
