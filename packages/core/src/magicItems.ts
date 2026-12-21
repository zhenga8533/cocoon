import type { Kind } from "@cocoon/game-data";
import type { UpgradeTask } from "./scheduler";

/**
 * Books finish an upgrade, including one underway. Hammers do a whole upgrade that hasn't
 * started, so it is instant and costs nothing. Each works on the kinds below, as in the game's
 * `boosters.csv`; the hero ones also cover pets.
 */
export const MAGIC_ITEMS = {
  hammerOfBuilding: { name: "Hammer of Building", hammer: true, kinds: ["building", "trap"] },
  hammerOfFighting: { name: "Hammer of Fighting", hammer: true, kinds: ["troop"] },
  hammerOfSpells: { name: "Hammer of Spells", hammer: true, kinds: ["spell"] },
  hammerOfHeroes: { name: "Hammer of Heroes", hammer: true, kinds: ["hero", "pet"] },
  bookOfBuilding: { name: "Book of Building", hammer: false, kinds: ["building", "trap"] },
  bookOfFighting: { name: "Book of Fighting", hammer: false, kinds: ["troop"] },
  bookOfSpells: { name: "Book of Spells", hammer: false, kinds: ["spell"] },
  bookOfHeroes: { name: "Book of Heroes", hammer: false, kinds: ["hero", "pet"] },
  bookOfEverything: {
    name: "Book of Everything",
    hammer: false,
    kinds: ["building", "trap", "troop", "spell", "hero", "pet"],
  },
} as const satisfies Record<string, { name: string; hammer: boolean; kinds: readonly Kind[] }>;

export type MagicItem = keyof typeof MAGIC_ITEMS;

/** In the order they are handed out: the narrowest first, so none is wasted on another's work. */
export const MAGIC_ITEM_ORDER = Object.keys(MAGIC_ITEMS) as MagicItem[];

export interface MagicTask extends UpgradeTask {
  kind: Kind;
  /** The book or hammer that does this upgrade. */
  magicItem?: MagicItem;
  /** Work time the book or hammer saves. */
  savedSeconds?: number;
  /** No book or hammer does this upgrade (supercharges, which they aren't known to do). */
  noMagicItems?: boolean;
}

/**
 * Hands out books and hammers to the longest upgrades they can do, and makes those upgrades
 * instant (hammers also free). Tasks are changed in place; returns the ones that got an item.
 *
 * Hammers go first, to upgrades not started yet, then books, which can also finish one underway.
 * The longest upgrade isn't always the one holding the plan up, but it saves the most work.
 */
export function applyMagicItems<T extends MagicTask>(
  tasks: readonly T[],
  counts: Partial<Record<MagicItem, number>>,
): T[] {
  const used: T[] = [];
  const open = tasks
    .filter((task) => task.durationSeconds > 0)
    .toSorted((a, b) => b.durationSeconds - a.durationSeconds || a.id.localeCompare(b.id));
  for (const magicItem of MAGIC_ITEM_ORDER) {
    const { hammer, kinds } = MAGIC_ITEMS[magicItem];
    let left = Math.max(0, Math.floor(counts[magicItem] ?? 0));
    for (const task of open) {
      if (left === 0) break;
      if (task.magicItem || task.noMagicItems) continue;
      if (!(kinds as readonly Kind[]).includes(task.kind)) continue;
      if (hammer && task.inProgress) continue;
      task.magicItem = magicItem;
      task.savedSeconds = task.durationSeconds;
      task.durationSeconds = 0;
      if (hammer) task.cost = [];
      used.push(task);
      left--;
    }
  }
  return used;
}
