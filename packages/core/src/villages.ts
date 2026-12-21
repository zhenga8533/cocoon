import type { GameDataBundle, Upgradable, Village } from "@cocoon/game-data";
import { maxLevelAt } from "./planner";
import type { VillageExport, VillageExportItem } from "./villageExport";

/** Each village's hall, whose level the village is known by, and its walls. */
const HALLS: Record<Village, string> = { home: "town-hall", builderBase: "builder-hall-bb" };
const WALLS: Record<Village, string> = { home: "wall", builderBase: "wall-bb" };

/** The building a village's level is named for: the Town Hall or the Builder Hall. */
export const isHall = (item: Upgradable) => HALLS[item.village] === item.key;
export const isWall = (item: Upgradable) => WALLS[item.village] === item.key;

/** The village's hall in the game data. */
export const hallOf = (bundle: GameDataBundle, village: Village) =>
  bundle.items.find((item) => item.village === village && isHall(item));

export type ExportList =
  | "buildings"
  | "traps"
  | "units"
  | "siege_machines"
  | "spells"
  | "heroes"
  | "pets"
  | "equipment"
  | "guardians"
  | "buildings2"
  | "traps2"
  | "units2"
  | "heroes2";

/** The lists of a village export that hold each village's items. */
export const EXPORT_LISTS: Record<Village, readonly ExportList[]> = {
  home: [
    "buildings",
    "traps",
    "units",
    "siege_machines",
    "spells",
    "heroes",
    "pets",
    "equipment",
    "guardians",
  ],
  builderBase: ["buildings2", "traps2", "units2", "heroes2"],
};

/** Where an export keeps a village's buildings and traps. */
export const PLACED_LISTS: Record<Village, { building: ExportList; trap: ExportList }> = {
  home: { building: "buildings", trap: "traps" },
  builderBase: { building: "buildings2", trap: "traps2" },
};

/** The village's hall level, or 0 when the export has none. */
export function hallLevelOf(
  bundle: GameDataBundle,
  village: VillageExport,
  which: Village = "home",
): number {
  const hall = hallOf(bundle, which);
  if (!hall) return 0;
  return Math.max(
    0,
    ...village[PLACED_LISTS[which].building]
      .filter((b) => b.data === hall.id)
      .map((b) => b.lvl ?? 0),
  );
}

/**
 * The builders a village has. At home: one per Builder's Hut, plus B.O.B once his hut is built.
 * On the Builder Base: the Master Builder, joined by O.T.T.O once his Outpost stands.
 */
export function buildersOf(
  bundle: GameDataBundle,
  village: VillageExport,
  which: Village = "home",
) {
  const copies = (key: string) => {
    const item = bundle.items.find((i) => i.key === key && i.village === which);
    return village[PLACED_LISTS[which].building]
      .filter((entry) => item && entry.data === item.id)
      .reduce((sum, entry) => sum + (entry.cnt ?? 1), 0);
  };
  if (which === "builderBase") return 1 + (copies("ottos-outpost-bb") > 0 ? 1 : 0);
  return Math.max(1, copies("builders-hut") + (copies("bobs-hut") > 0 ? 1 : 0));
}

/**
 * Whether an entry's timer is for a supercharge rather than a level: a building can't go past the
 * top level its Town Hall allows, so a timer there is the next supercharge.
 */
export const isSupercharging = (item: Upgradable, entry: VillageExportItem, hallLevel: number) =>
  Boolean(entry.timer) &&
  Boolean(item.supercharges?.length) &&
  (entry.lvl ?? 0) > 0 &&
  (entry.lvl ?? 0) >= maxLevelAt(item, hallLevel);
