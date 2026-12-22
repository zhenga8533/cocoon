import type { GameDataBundle, Upgradable } from "@cocoon/game-data";
import { maxLevelAt } from "./planner";
import type { VillageExport } from "./villageExport";

/** The three ores hero equipment is upgraded with, commonest first. */
export const ORES = ["shinyOre", "glowyOre", "starryOre"] as const;
export type Ore = (typeof ORES)[number];
export type OreAmounts = Record<Ore, number>;

export const noOre = (): OreAmounts => ({ shinyOre: 0, glowyOre: 0, starryOre: 0 });

/** A hero and the equipment it can wear at a Town Hall level, in game-data order. */
export interface HeroEquipment {
  hero: Upgradable;
  equipment: Upgradable[];
}

/**
 * The heroes a Town Hall has, each with the equipment its Blacksmith can upgrade. Equipment the
 * game data gives no hero is left out.
 */
export function equipmentByHero(bundle: GameDataBundle, townHall: number): HeroEquipment[] {
  const heroes = bundle.items.filter(
    (item) => item.kind === "hero" && item.village === "home" && maxLevelAt(item, townHall) > 0,
  );
  return heroes
    .map((hero) => ({
      hero,
      equipment: bundle.items.filter(
        (item) =>
          item.kind === "equipment" && item.hero === hero.id && maxLevelAt(item, townHall) > 0,
      ),
    }))
    .filter((group) => group.equipment.length > 0);
}

/** The ore it takes to raise a piece of equipment from level `from` to `to` (0 is not unlocked). */
export function oreToLevel(item: Upgradable, from: number, to: number): OreAmounts {
  const ore = noOre();
  for (const level of item.levels.slice(Math.max(0, from), Math.max(0, to))) {
    for (const { resource, amount } of level.cost) {
      if (resource === "shinyOre" || resource === "glowyOre" || resource === "starryOre") {
        ore[resource] += amount;
      }
    }
  }
  return ore;
}

export const addOre = (a: OreAmounts, b: OreAmounts): OreAmounts => ({
  shinyOre: a.shinyOre + b.shinyOre,
  glowyOre: a.glowyOre + b.glowyOre,
  starryOre: a.starryOre + b.starryOre,
});

/** Each piece of equipment's level in a village export, by id. */
export function equipmentLevelsOf(village: VillageExport): Map<number, number> {
  const levels = new Map<number, number>();
  for (const entry of village.equipment) {
    levels.set(entry.data, Math.max(levels.get(entry.data) ?? 0, entry.lvl ?? 0));
  }
  return levels;
}

/** The level a village has a troop, spell or equipment at; 0 when it hasn't. */
export function unitLevelOf(village: VillageExport, item: Upgradable): number {
  const owned = [
    ...village.units,
    ...village.siege_machines,
    ...village.spells,
    ...village.equipment,
  ];
  return Math.max(0, ...owned.filter((e) => e.data === item.id).map((e) => e.lvl ?? 0));
}

export type WarResult = "win" | "draw" | "lose";

/**
 * The ore a player of a Town Hall level gets from clan wars in a week: the most a war pays, times
 * the share the result pays, times the wars. Zero when the game data has no war ore.
 */
export function warOrePerWeek(
  bundle: GameDataBundle,
  townHall: number,
  warsPerWeek: number,
  result: WarResult,
): OreAmounts {
  const rules = bundle.warOre;
  const perWar = rules?.byHall[Math.min(townHall, rules.byHall.length) - 1];
  if (!rules || !perWar) return noOre();
  const share = (warsPerWeek * rules.percent[result]) / 100;
  return {
    shinyOre: Math.floor(perWar.shinyOre * share),
    glowyOre: Math.floor(perWar.glowyOre * share),
    starryOre: Math.floor(perWar.starryOre * share),
  };
}

/**
 * Weeks of income it takes to have `needed` of each ore, rounded up: 0 for none needed, and
 * Infinity where some is needed but none comes in. `overall` is the longest.
 */
export function oreWeeks(
  needed: OreAmounts,
  perWeek: OreAmounts,
): OreAmounts & { overall: number } {
  const weeks = noOre();
  for (const ore of ORES) {
    weeks[ore] =
      needed[ore] <= 0
        ? 0
        : perWeek[ore] > 0
          ? Math.ceil(needed[ore] / perWeek[ore])
          : Number.POSITIVE_INFINITY;
  }
  return { ...weeks, overall: Math.max(...ORES.map((ore) => weeks[ore])) };
}
