import type { Upgradable, Village } from "@cocoon/game-data";
import { addLevelCost, type EitherCost, type SplitCost } from "./cost";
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
  either: EitherCost[];
}

/** How many walls are at each level, by level. */
export type WallCounts = ReadonlyMap<number, number>;

/**
 * The cost of raising every wall below `target` to it, one level at a time. From the level where
 * walls take either gold or elixir, that part of the cost is kept apart so a player can split it.
 */
export function wallUpgradeCost(wall: Upgradable, counts: WallCounts, target: number): WallCost {
  const split: SplitCost = { cost: {}, either: [] };
  let walls = 0;
  let upgrades = 0;
  for (const [from, count] of counts) {
    if (count <= 0 || from >= target) continue;
    walls += count;
    for (let level = Math.max(from, 0) + 1; level <= target; level++) {
      const step = wall.levels[level - 1];
      if (!step) throw new RangeError(`${wall.name} has no level ${level}`);
      upgrades += count;
      addLevelCost(split, step, count);
    }
  }
  return { walls, upgrades, fixed: split.cost, either: split.either };
}

/** A village's walls by level, from its export: the home village's, or the Builder Base's. */
export function wallCountsOf(
  wall: Upgradable,
  village: VillageExport,
  side: Village = wall.village,
): Map<number, number> {
  const counts = new Map<number, number>();
  for (const entry of side === "home" ? village.buildings : village.buildings2) {
    if (entry.data !== wall.id) continue;
    const level = entry.lvl ?? 0;
    counts.set(level, (counts.get(level) ?? 0) + (entry.cnt ?? 1));
  }
  return counts;
}
