import type { GameDataBundle, LootRules } from "@cocoon/game-data";
import { maxLevelAt } from "./planner";

export interface LootAmounts {
  gold: number;
  elixir: number;
  darkElixir: number;
}

/** What a village holds: in storages (the Town Hall's own storage included) and collectors. */
export interface VillageLoot {
  storages: LootAmounts;
  collectors: LootAmounts;
}

/** Percent of the loot an attacker gets for the gap between their Town Hall and the defender's. */
export function hallDifferencePercent(rules: LootRules, attacker: number, defender: number) {
  const { offset, percent } = rules.hallDifference;
  const index = Math.min(percent.length - 1, Math.max(0, offset + attacker - defender));
  return percent[index] ?? 100;
}

/**
 * The most an attack can take from a village, as the game's loot rules put it: a share of each
 * storage resource up to the defender's Town Hall cap, a share of what sits in collectors, then
 * the whole scaled by the gap between the two Town Halls. An estimate: the game rounds as it goes.
 */
export function availableLoot(
  rules: LootRules,
  village: VillageLoot,
  defender: number,
  attacker: number,
): LootAmounts {
  const hall = rules.byHall[Math.min(rules.byHall.length, Math.max(1, defender)) - 1];
  if (!hall) throw new RangeError(`no loot rules for Town Hall ${defender}`);
  const scale = hallDifferencePercent(rules, attacker, defender) / 100;
  const take = (stored: number, percent: number, cap: number, collected: number, share: number) =>
    Math.floor((Math.min((stored * percent) / 100, cap) + (collected * share) / 100) * scale);
  const { storages, collectors } = village;
  return {
    gold: take(
      storages.gold,
      hall.storagePercent,
      hall.storageCap,
      collectors.gold,
      rules.collectorPercent,
    ),
    elixir: take(
      storages.elixir,
      hall.storagePercent,
      hall.storageCap,
      collectors.elixir,
      rules.collectorPercent,
    ),
    darkElixir: take(
      storages.darkElixir,
      hall.darkStoragePercent,
      hall.darkStorageCap,
      collectors.darkElixir,
      rules.darkCollectorPercent,
    ),
  };
}

/**
 * The most an attack on a base of a Town Hall level pays in a clan war. War takes nothing from the
 * defender's storages, and the attacker's own Town Hall makes no difference
 * (`USE_TOWNHALL_LOOT_PENALTY_IN_WAR` is off). Undefined when the game data has no war loot.
 */
export function warLoot(rules: LootRules, base: number): LootAmounts | undefined {
  const hall = rules.byHall[Math.min(rules.byHall.length, Math.max(1, base)) - 1];
  if (hall?.warCap === undefined || hall.darkWarCap === undefined) return undefined;
  return { gold: hall.warCap, elixir: hall.warCap, darkElixir: hall.darkWarCap };
}

/**
 * What full storages hold at a Town Hall level, with every storage built and maxed for it: the
 * Town Hall and the gold, elixir and dark elixir storages.
 */
export function fullStorage(bundle: GameDataBundle, townHall: number): LootAmounts {
  const total: LootAmounts = { gold: 0, elixir: 0, darkElixir: 0 };
  for (const item of bundle.items) {
    if (item.village !== "home" || item.kind !== "building") continue;
    const count = item.key === "town-hall" ? 1 : (item.countByHall?.[townHall - 1] ?? 0);
    const storage = item.levels[maxLevelAt(item, townHall) - 1]?.storage;
    if (!count || !storage) continue;
    for (const resource of ["gold", "elixir", "darkElixir"] as const) {
      total[resource] += (storage[resource] ?? 0) * count;
    }
  }
  return total;
}
