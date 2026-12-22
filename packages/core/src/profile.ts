import type { GameDataBundle, Kind, Upgradable } from "@cocoon/game-data";
import { maxLevelAt } from "./planner";

/** One troop, spell, hero, pet or piece of equipment as a player profile lists it. */
export interface ProfileUnit {
  name: string;
  level: number;
  /** The game's overall max, whatever the player's Town Hall. */
  maxLevel: number;
  village: string;
  /** Equipment a hero has on. */
  equipment?: readonly ProfileUnit[];
  /** Set on boosted super troops (the API leaves it out on the rest). */
  superTroopIsActive?: boolean;
}

/** The parts of a player profile (as the official API returns it) that progress is read from. */
export interface ProfileInput {
  townHallLevel: number;
  builderHallLevel?: number;
  heroes: readonly ProfileUnit[];
  heroEquipment: readonly ProfileUnit[];
  troops: readonly ProfileUnit[];
  spells: readonly ProfileUnit[];
}

export interface UnitProgress {
  name: string;
  level: number;
  /** The highest level the player's hall allows, or the game's max for an unknown unit. */
  maxLevel: number;
  /** The game-data item, when the bundle knows this unit. */
  item?: Upgradable;
  /** The art to show, for a unit that isn't an item (Clan Capital troops); else the item's key. */
  artKey?: string;
  equipment?: UnitProgress[];
}

export interface UnitGroup {
  title: string;
  units: UnitProgress[];
  /** Levels done and levels the hall allows, summed over the group. */
  done: number;
  total: number;
}

export interface VillageProgress {
  village: "home" | "builderBase";
  hallLevel: number;
  groups: UnitGroup[];
  /** Over every group but equipment, which doesn't make a village rushed. */
  done: number;
  total: number;
  /** Super troops boosted now. */
  activeSuperTroops: string[];
}

const KINDS: ReadonlySet<Kind> = new Set(["troop", "spell", "hero", "pet", "equipment"]);
const FIXED_TITLES: Partial<Record<Kind, string>> = {
  hero: "Heroes",
  pet: "Pets",
  equipment: "Hero equipment",
};
const OTHER = "Other";

/**
 * A player's troops, spells, heroes, pets and equipment, matched to the game data by name and
 * measured against what their Town Hall (or Builder Hall) allows. Troops and spells are grouped
 * by the building that makes them, so new kinds sort themselves out.
 */
export function profileProgress(bundle: GameDataBundle, profile: ProfileInput): VillageProgress[] {
  const byId = new Map(bundle.items.map((item) => [item.id, item]));
  const superTroops = new Set(bundle.superTroops ?? []);
  const byName = new Map<string, Upgradable>();
  for (const item of bundle.items) {
    if (KINDS.has(item.kind)) byName.set(`${item.village}:${item.name}`, item);
  }
  // Group titles in game-data order: troops and spells by the building their first level needs.
  const titleOf = (item: Upgradable) => {
    const fixed = FIXED_TITLES[item.kind];
    if (fixed) return fixed;
    const building = item.levels[0]?.requires?.id;
    return (building !== undefined && byId.get(building)?.name) || OTHER;
  };
  const order = [
    ...new Set([
      ...Object.values(FIXED_TITLES),
      ...bundle.items.filter((item) => KINDS.has(item.kind)).map(titleOf),
    ]),
    OTHER,
  ];

  const rank = new Map(bundle.items.map((item, index) => [item.id, index]));
  const rankOf = (unit: UnitProgress) =>
    (unit.item && rank.get(unit.item.id)) ?? Number.MAX_SAFE_INTEGER;

  const villages: VillageProgress[] = [];
  const halls = [
    ["home", profile.townHallLevel],
    ["builderBase", profile.builderHallLevel ?? 0],
  ] as const;
  for (const [village, hallLevel] of halls) {
    if (hallLevel < 1) continue;
    const progressOf = (unit: ProfileUnit): UnitProgress => {
      const item = byName.get(`${village}:${unit.name}`);
      const allowed = item ? maxLevelAt(item, hallLevel) : unit.maxLevel;
      return {
        name: unit.name,
        level: unit.level,
        maxLevel: Math.max(unit.level, allowed),
        ...(item ? { item } : {}),
        ...(unit.equipment?.length ? { equipment: unit.equipment.map(progressOf) } : {}),
      };
    };

    const groups = new Map<string, UnitProgress[]>();
    const activeSuperTroops: string[] = [];
    const all = [...profile.heroes, ...profile.heroEquipment, ...profile.troops, ...profile.spells];
    for (const unit of all) {
      if (unit.village !== village) continue;
      const progress = progressOf(unit);
      if (!progress.item && (superTroops.has(unit.name) || unit.superTroopIsActive !== undefined)) {
        // Super troops are boosts of troops listed already; only say which are on. The API marks
        // only boosted ones, so the rest are known by name from the game data.
        if (unit.superTroopIsActive) activeSuperTroops.push(unit.name);
        continue;
      }
      const title = progress.item ? titleOf(progress.item) : OTHER;
      groups.set(title, [...(groups.get(title) ?? []), progress]);
    }

    const list: UnitGroup[] = order
      .filter((title) => groups.has(title))
      .map((title) => {
        const units = (groups.get(title) ?? []).toSorted((a, b) => rankOf(a) - rankOf(b));
        return {
          title,
          units,
          done: units.reduce((sum, unit) => sum + unit.level, 0),
          total: units.reduce((sum, unit) => sum + unit.maxLevel, 0),
        };
      });
    const counted = list.filter((group) => group.title !== FIXED_TITLES.equipment);
    villages.push({
      village,
      hallLevel,
      groups: list,
      done: counted.reduce((sum, group) => sum + group.done, 0),
      total: counted.reduce((sum, group) => sum + group.total, 0),
      activeSuperTroops,
    });
  }
  return villages;
}
