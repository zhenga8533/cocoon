import type { Resource, UpgradeLevel } from "@cocoon/game-data";
import type { ResourceTotals } from "./planner";

/** An amount any one of `resources` pays, such as walls that take gold or elixir. */
export interface EitherCost {
  resources: Resource[];
  amount: number;
}

/** Costs split into what only one resource pays and what either of two pays. */
export interface SplitCost {
  cost: ResourceTotals;
  either: EitherCost[];
}

/**
 * Adds a level's cost `times` over. A cost the level's `alternativeCost` matches in another
 * resource (walls from some level) goes to `either`, so a player can split it as they like.
 */
export function addLevelCost(into: SplitCost, level: UpgradeLevel, times: number): void {
  const alternative = level.alternativeCost ?? [];
  for (const { resource, amount } of level.cost) {
    const other = alternative.find((alt) => alt.amount === amount && alt.resource !== resource);
    if (!other) {
      into.cost[resource] = (into.cost[resource] ?? 0) + amount * times;
      continue;
    }
    addEither(into.either, { resources: [resource, other.resource], amount: amount * times });
  }
}

/** Adds an either-or amount to a list, onto the entry for the same resources if there is one. */
export function addEither(into: EitherCost[], cost: EitherCost): void {
  const same = into.find((e) => e.resources.join() === cost.resources.join());
  if (same) same.amount += cost.amount;
  else into.push({ resources: [...cost.resources], amount: cost.amount });
}
