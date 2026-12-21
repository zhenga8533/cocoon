import type { Village } from "@cocoon/game-data";

/** How the planner speaks of each village's hall and workers, and the art it shows for them. */
export interface VillageWords {
  /** The hall the village is known by. */
  hall: string;
  /** Its short form, as in "TH17". */
  hallShort: string;
  hallArt: string;
  /** The building that stands for the builders. */
  builderArt: string;
  /** The research building. */
  lab: string;
  labArt: string;
}

export const VILLAGE_WORDS: Record<Village, VillageWords> = {
  home: {
    hall: "Town Hall",
    hallShort: "TH",
    hallArt: "town-hall",
    builderArt: "builders-hut",
    lab: "Laboratory",
    labArt: "laboratory",
  },
  builderBase: {
    hall: "Builder Hall",
    hallShort: "BH",
    hallArt: "builder-hall-bb",
    builderArt: "ottos-outpost-bb",
    lab: "Star Laboratory",
    labArt: "star-laboratory-bb",
  },
};

/** The halls' keys, to tell hall upgrades apart in a schedule. */
export const HALL_KEYS: ReadonlySet<string> = new Set(
  Object.values(VILLAGE_WORDS).map((words) => words.hallArt),
);

/** What each village is called in the planner's switch. */
export const VILLAGE_LABELS: Record<Village, string> = {
  home: "Home village",
  builderBase: "Builder Base",
};
