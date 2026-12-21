import type { GameDataBundle, Village } from "@cocoon/game-data";
import { maxLevelAt } from "./planner";
import type { VillageExport, VillageExportItem } from "./villageExport";
import { copiesAllowed, isHall, isWall, mergedAtMax } from "./villages";

/** The Builder Hall that goes with a sample's Town Hall: the Builder Base opens at Town Hall 6. */
const builderHallFor = (townHallLevel: number) => Math.min(10, Math.max(0, townHallLevel - 5));

/**
 * A made-up village at a Town Hall level, for trying the planner without an export. Items sit a
 * few levels below their max in a fixed pattern, a few copies are missing, and a few upgrades are
 * underway, so every part of the planner has something to show. From Town Hall 6 it has a Builder
 * Base too, made the same way.
 */
export function createSampleVillage(bundle: GameDataBundle, townHallLevel: number): VillageExport {
  const village: VillageExport = {
    tag: "#SAMPLE",
    buildings: [],
    traps: [],
    units: [],
    siege_machines: [],
    spells: [],
    heroes: [],
    pets: [],
    equipment: [],
    guardians: [],
    buildings2: [],
    traps2: [],
    units2: [],
    heroes2: [],
    helpers: [],
  };
  const lists = {
    home: {
      building: village.buildings,
      trap: village.traps,
      troop: village.units,
      spell: village.spells,
      hero: village.heroes,
      pet: village.pets,
      equipment: village.equipment,
      guardian: village.guardians,
    },
    builderBase: {
      building: village.buildings2,
      trap: village.traps2,
      troop: village.units2,
      hero: village.heroes2,
    },
  } as const satisfies Record<Village, unknown>;
  const halls: Record<Village, number> = {
    home: townHallLevel,
    builderBase: builderHallFor(townHallLevel),
  };
  /** Upgrades left underway in each village: one per builder, less one. */
  const upgrading: Record<Village, { left: number; count: number }> = {
    home: { left: 3, count: 0 },
    builderBase: { left: 1, count: 0 },
  };

  bundle.items.forEach((item, i) => {
    const hall = halls[item.village];
    const listFor: Partial<Record<string, VillageExportItem[]>> = lists[item.village];
    const list = listFor[item.kind];
    if (hall < 1 || !list) return;
    if (isHall(item)) {
      list.push({ data: item.id, lvl: hall, cnt: 1 });
      return;
    }
    const max = maxLevelAt(item, hall);
    if (max === 0) return;
    // Equipment comes from events; keep a handful so the list stays realistic.
    if (item.kind === "equipment" && i % 4 !== 0) return;

    const first = item.levels[0]?.level ?? 1;
    const behind =
      item.kind === "equipment" ? 3 + (i % 5) : (i % 4) + (item.levels.length > 30 ? 8 : 0);
    const level = Math.max(first, max - behind);
    const placed = item.kind === "building" || item.kind === "trap";
    // Samples have merged what their hall allows.
    const allowed = placed ? (copiesAllowed(bundle, item, hall, mergedAtMax(hall)) ?? 1) : 1;
    // Walls are all placed but lag behind; a few other buildings are missing a copy.
    const count = isWall(item) || allowed === 1 ? allowed : allowed - (i % 7 === 0 ? 1 : 0);
    if (count <= 0) return;

    const entry: VillageExportItem = { data: item.id, lvl: level, cnt: count };
    const underway = upgrading[item.village];
    if (level < max && underway.left > 0 && (item.kind === "building" || item.kind === "hero")) {
      // One copy upgrading, the rest idle.
      underway.left--;
      underway.count++;
      list.push({ data: item.id, lvl: level, cnt: 1, timer: 3_600 * 20 * underway.count });
      if (count > 1) list.push({ ...entry, cnt: count - 1 });
      return;
    }
    list.push(entry);
  });
  // Helpers at the best level the Town Hall allows, ready to work.
  for (const helper of bundle.helpers ?? []) {
    const level = helper.levels.findLast((l) => l.hallLevel <= townHallLevel);
    if (level) village.helpers.push({ data: helper.id, lvl: level.level });
  }
  return village;
}
