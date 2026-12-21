/** The game data files the pipeline reads, by role, with their path on Supercell's asset CDN. */
export const DATA_FILES = {
  buildings: "logic/buildings.csv",
  characters: "logic/characters.csv",
  traps: "logic/traps.csv",
  spells: "logic/spells.csv",
  heroes: "logic/heroes.csv",
  pets: "logic/pets.csv",
  equipment: "logic/character_items.csv",
  abilities: "logic/special_abilities.csv",
  townHallLevels: "logic/townhall_levels.csv",
  globals: "logic/globals.csv",
  resources: "logic/resources.csv",
  superLicences: "logic/super_licences.csv",
  weapons: "logic/weapons.csv",
  builderBaseStages: "logic/bb_stages.csv",
  guardians: "logic/guardians.csv",
  upgradeData: "logic/upgrade_data.csv",
  helpers: "logic/villager_apprentices.csv",
  miniLevels: "logic/mini_levels.csv",
  texts: "localization/texts.csv",
} as const;

export type DataFile = keyof typeof DATA_FILES;

export const ASSET_BASE_URL = "https://game-assets.clashofclans.com";
