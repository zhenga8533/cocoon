import type { GameDataBundle } from "@cocoon/game-data";
import { maxLevelAt } from "./planner";
import type { VillageExport, VillageExportItem } from "./villageExport";

/**
 * A made-up village at a Town Hall level, for trying the planner without an export. Items sit a
 * few levels below their max in a fixed pattern, a few copies are missing, and a few upgrades are
 * underway, so every part of the planner has something to show.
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
    helpers: [],
  };
  const listFor = {
    building: village.buildings,
    trap: village.traps,
    troop: village.units,
    spell: village.spells,
    hero: village.heroes,
    pet: village.pets,
    equipment: village.equipment,
    guardian: village.guardians,
  } as const;

  let upgrading = 0;
  bundle.items.forEach((item, i) => {
    if (item.village !== "home") return;
    if (item.key === "town-hall") {
      village.buildings.push({ data: item.id, lvl: townHallLevel, cnt: 1 });
      return;
    }
    const max = maxLevelAt(item, townHallLevel);
    if (max === 0) return;
    // Equipment comes from events; keep a handful so the list stays realistic.
    if (item.kind === "equipment" && i % 4 !== 0) return;

    const behind =
      item.kind === "equipment" ? 3 + (i % 5) : (i % 4) + (item.levels.length > 30 ? 8 : 0);
    const level = Math.max(1, max - behind);
    const placed = item.kind === "building" || item.kind === "trap";
    const allowed = placed ? (item.countByHall?.[townHallLevel - 1] ?? 1) : 1;
    // Walls are all placed but lag behind; a few other buildings are missing a copy.
    const count = item.key === "wall" || allowed === 1 ? allowed : allowed - (i % 7 === 0 ? 1 : 0);
    if (count <= 0) return;

    const entry: VillageExportItem = { data: item.id, lvl: level, cnt: count };
    if (level < max && upgrading < 3 && (item.kind === "building" || item.kind === "hero")) {
      // One copy upgrading, the rest idle.
      upgrading++;
      listFor[item.kind].push({ data: item.id, lvl: level, cnt: 1, timer: 3_600 * 20 * upgrading });
      if (count > 1) listFor[item.kind].push({ ...entry, cnt: count - 1 });
      return;
    }
    listFor[item.kind].push(entry);
  });
  // Helpers at the best level the Town Hall allows, ready to work.
  for (const helper of bundle.helpers ?? []) {
    const level = helper.levels.findLast((l) => l.hallLevel <= townHallLevel);
    if (level) village.helpers.push({ data: helper.id, lvl: level.level });
  }
  return village;
}
