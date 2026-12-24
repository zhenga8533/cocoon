import type { GameDataBundle, Upgradable } from "@cocoon/game-data";
import { maxLevelAt } from "./planner";

/** Room in an army, or what an army takes up. */
export interface ArmyRoom {
  troops: number;
  spells: number;
  siegeMachines: number;
}

/** How an army builder sorts what can be trained, by the building that trains it. */
export type ArmyGroup =
  | "elixirTroops"
  | "darkTroops"
  | "superTroops"
  | "squads"
  | "siegeMachines"
  | "elixirSpells"
  | "darkSpells"
  | "seasonalTroops"
  | "seasonalSpells";

/** The building that trains each group, by its key in the game data. */
const GROUP_BUILDINGS: Readonly<Record<string, ArmyGroup>> = {
  barracks: "elixirTroops",
  "dark-barracks": "darkTroops",
  "squad-barracks": "squads",
  workshop: "siegeMachines",
  "spell-factory": "elixirSpells",
  "dark-spell-factory": "darkSpells",
};

export const ARMY_GROUPS: readonly ArmyGroup[] = [
  "elixirTroops",
  "darkTroops",
  "superTroops",
  "squads",
  "siegeMachines",
  "elixirSpells",
  "darkSpells",
  "seasonalTroops",
  "seasonalSpells",
];

/** Groups of event troops and spells, which the game offers only while their event runs. */
export const SEASONAL_GROUPS: readonly ArmyGroup[] = ["seasonalTroops", "seasonalSpells"];

/** Whether a group's units take spell room rather than troop room. */
export const isSpellGroup = (group: ArmyGroup) =>
  group === "elixirSpells" || group === "darkSpells" || group === "seasonalSpells";

const CLAN_CASTLE = "clan-castle";

const emptyRoom = (): ArmyRoom => ({ troops: 0, spells: 0, siegeMachines: 0 });

/**
 * The room a Town Hall level gives when every army building is built and maxed for it: Army
 * Camps, Spell Factories and the Workshop for the army, and the Clan Castle for reinforcements.
 */
export function armyCapacity(
  bundle: GameDataBundle,
  townHall: number,
): { army: ArmyRoom; clanCastle: ArmyRoom } {
  const army = emptyRoom();
  const clanCastle = emptyRoom();
  for (const item of bundle.items) {
    if (item.village !== "home" || item.kind !== "building") continue;
    const count = item.countByHall?.[townHall - 1] ?? 0;
    const level = item.levels[maxLevelAt(item, townHall) - 1];
    if (!count || !level?.capacity) continue;
    const room = item.key === CLAN_CASTLE ? clanCastle : army;
    room.troops += (level.capacity.troops ?? 0) * count;
    room.spells += (level.capacity.spells ?? 0) * count;
    room.siegeMachines += (level.capacity.siegeMachines ?? 0) * count;
  }
  return { army, clanCastle };
}

/**
 * Super troops as items, so they can be listed like any troop. A super troop has its original's
 * level, so its levels are the original's from the one needed to boost it, each reachable once
 * the Town Hall can boost super troops at all. They cost nothing: they are boosted, not upgraded.
 * Listed in the game's order.
 */
export function superTroopItems(bundle: GameDataBundle): Upgradable[] {
  const boosts = bundle.superTroopBoosts;
  if (!boosts) return [];
  const byId = new Map(bundle.items.map((item) => [item.id, item]));
  const items: Upgradable[] = [];
  for (const troop of boosts.troops) {
    const original = byId.get(troop.original);
    if (!original) continue;
    const levels = original.levels
      .filter((level) => level.level >= troop.minOriginalLevel)
      .map((level) => ({
        level: level.level,
        cost: [],
        durationSeconds: 0,
        hallLevel: Math.max(level.hallLevel, boosts.minHallLevel),
      }));
    if (!levels.length) continue;
    items.push({
      id: troop.id,
      key: troop.key,
      name: troop.name,
      ...(troop.tid ? { tid: troop.tid } : {}),
      kind: "troop",
      village: "home",
      ...(troop.icon ? { icon: troop.icon } : {}),
      housingSpace: troop.housingSpace,
      levels,
    });
  }
  // Rows in the troops file follow the barracks, elixir troops first.
  return items.sort((a, b) => a.id - b.id);
}

/**
 * Seasonal troops and spells as items, so they can be listed like any troop: a Town Hall gets the
 * highest level it reaches, at no cost (they aren't researched). In the game's order.
 */
export function seasonalItems(bundle: GameDataBundle): Upgradable[] {
  return (bundle.seasonalTroops ?? []).map((unit) => ({
    id: unit.id,
    key: unit.key,
    name: unit.name,
    ...(unit.tid ? { tid: unit.tid } : {}),
    kind: unit.kind,
    village: "home",
    ...(unit.icon ? { icon: unit.icon } : {}),
    housingSpace: unit.housingSpace,
    levels: unit.hallLevels.map((hallLevel, i) => ({
      level: i + 1,
      cost: [],
      durationSeconds: 0,
      hallLevel,
    })),
  }));
}

/**
 * Home-village troops, super troops, squads, siege machines, spells and seasonal troops and spells
 * by group, with the Town Hall that unlocks each. Anything not trained in one of the army
 * buildings is left out.
 */
export function armyUnits(bundle: GameDataBundle): Map<ArmyGroup, Upgradable[]> {
  const buildings = new Map(bundle.items.map((item) => [item.id, item]));
  const groups = new Map<ArmyGroup, Upgradable[]>(ARMY_GROUPS.map((group) => [group, []]));
  for (const item of bundle.items) {
    if (item.village !== "home" || (item.kind !== "troop" && item.kind !== "spell")) continue;
    if (!item.housingSpace) continue;
    const producer = buildings.get(item.levels[0]?.requires?.id ?? -1);
    const group = producer ? GROUP_BUILDINGS[producer.key] : undefined;
    if (group) groups.get(group)?.push(item);
  }
  groups.set("superTroops", superTroopItems(bundle));
  const seasonal = seasonalItems(bundle);
  groups.set(
    "seasonalTroops",
    seasonal.filter((item) => item.kind === "troop"),
  );
  groups.set(
    "seasonalSpells",
    seasonal.filter((item) => item.kind === "spell"),
  );
  return groups;
}

/**
 * The kinds of super troop in an army, in the order first added. The game boosts only a few at
 * once (`superTroopBoosts.maxActive`), so an army can't hold more kinds than that; a Clan Castle
 * can, as each comes from a different clanmate's boost.
 */
export function superTroopKinds(
  slots: readonly ArmySlot[],
  units: ReadonlyMap<number, { group: ArmyGroup }>,
): number[] {
  return slots
    .filter((slot) => slot.count > 0 && units.get(slot.id)?.group === "superTroops")
    .map((slot) => slot.id);
}

/** The housing space a unit takes at the highest level a Town Hall allows: a squad's can shrink. */
export function housingAt(item: Upgradable, townHall: number): number {
  const level = item.levels[maxLevelAt(item, townHall) - 1];
  return level?.housingSpace ?? item.housingSpace ?? 1;
}

/** One kind of unit in an army: its game-data id and how many. */
export interface ArmySlot {
  id: number;
  count: number;
}

/**
 * The room an army takes up. Siege machines count one each against the Workshop (or the Clan
 * Castle), not against housing space.
 */
export function armyHousing(
  slots: readonly ArmySlot[],
  units: ReadonlyMap<number, { group: ArmyGroup; housingSpace: number }>,
): ArmyRoom {
  const room = emptyRoom();
  for (const { id, count } of slots) {
    const unit = units.get(id);
    if (!unit || count <= 0) continue;
    if (unit.group === "siegeMachines") room.siegeMachines += count;
    else if (isSpellGroup(unit.group)) {
      room.spells += unit.housingSpace * count;
    } else room.troops += unit.housingSpace * count;
  }
  return room;
}

/** Id bases of the game files troops and spells come from. */
const CHARACTER_BASE = 4_000_000;
const SPELL_BASE = 26_000_000;
const MAX_COUNT = 999;

/**
 * An army as the game's army links write it: `u` then troops, `s` then spells, each a
 * `-`-separated list of `{count}x{row}`, as in `u10x0-5x1s2x0` (ten Barbarians, five Archers, two
 * Lightning Spells). The numbers are the units' global ids less their file's base.
 */
export function formatArmyCode(slots: readonly ArmySlot[]): string {
  const part = (base: number) =>
    slots
      .filter((slot) => slot.count > 0 && Math.floor(slot.id / 1_000_000) * 1_000_000 === base)
      .map((slot) => `${Math.min(slot.count, MAX_COUNT)}x${slot.id - base}`)
      .join("-");
  const troops = part(CHARACTER_BASE);
  const spells = part(SPELL_BASE);
  return `${troops ? `u${troops}` : ""}${spells ? `s${spells}` : ""}`;
}

/** Reads an army code back into slots; null when it isn't one. Repeated units add up. */
export function parseArmyCode(code: string): ArmySlot[] | null {
  const match = /^(?:u([\dx-]+))?(?:s([\dx-]+))?$/.exec(code);
  if (!match || code.length > 500) return null;
  const counts = new Map<number, number>();
  for (const [list, base] of [
    [match[1], CHARACTER_BASE],
    [match[2], SPELL_BASE],
  ] as const) {
    if (list === undefined) continue;
    for (const entry of list.split("-")) {
      const parts = /^(\d{1,3})x(\d{1,4})$/.exec(entry);
      if (!parts) return null;
      const id = base + Number(parts[2]);
      counts.set(id, Math.min(MAX_COUNT, (counts.get(id) ?? 0) + Number(parts[1])));
    }
  }
  return [...counts].filter(([, count]) => count > 0).map(([id, count]) => ({ id, count }));
}

/** A link that opens the army in the game, ready to save or train. */
export const armyLink = (slots: readonly ArmySlot[]) =>
  `https://link.clashofclans.com/en?action=CopyArmy&army=${formatArmyCode(slots)}`;
