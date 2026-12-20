import { parseSupercellCsv } from "../pipeline/csv.ts";
import type { Tables } from "../pipeline/normalize.ts";

/** Builds a Supercell-style CSV: column row, type row, then data rows. */
const csv = (columns: string, types: string, ...rows: string[]) =>
  [columns, types, ...rows].join("\n");

/** A tiny, made-up game in the shape of the real files. Numbers are not real game values. */
export const rawFiles: Record<keyof Tables, string> = {
  buildings: csv(
    "Name,TID,BuildingClass,VillageType,BuildingLevel,BuildResource,AltBuildResource,BuildCost,BuildTimeD,BuildTimeH,BuildTimeM,BuildTimeS,TownHallLevel,Width,Hitpoints,DPS,SWF,ExportName,ExportNameBase,MaxStoredGold",
    "String,String,String,int,int,String,String,int,int,int,int,int,int,int,int,int,String,String,String,int",
    "Barrack,TID_BARRACK,Army,,1,Elixir,,100,,,1,,1,3,250,,,,,",
    ",,,,2,,,500,,1,,,2,,300,,,,,",
    "Laboratory,TID_LAB,Army,,1,Elixir,,1000,,1,,,3,3,500,,,,,",
    ",,,,2,,,5000,1,,,,4,,550,,,,,",
    "Spell Forge,TID_SPELL_FORGE,Army,,1,Elixir,,2000,,2,,,5,3,400,,,,,",
    "Cannon,TID_CANNON,Defense,,1,Gold,,250,,,,10,1,3,300,9,sc/buildings.sc,cannon_lvl1,cannon_base,",
    ",,,,2,,,1000,,,15,,2,,360,11,,cannon_lvl2,,",
    "Wall,TID_WALL,Wall,,1,Gold,,50,,,,,2,1,100,,,,,",
    ",,,,2,,Elixir,1000,,,,,3,,200,,,,,",
    "Goblin Hut,TID_GOBLIN_HUT,Npc,,1,,,,,,,,1,2,100,,,,,",
    "Blacksmith,TID_SMITHY,Army,,1,Gold,,10000,1,,,,8,3,700,,,,,",
    ",,,,2,,,20000,2,,,,9,,750,,,,,",
    "Pet House,TID_PET_HOUSE,Army,,1,DarkElixir,,5000,2,,,,14,3,700,,,,,",
    ",,,,2,,,6000,3,,,,15,,750,,,,,",
    "Star Laboratory,TID_STAR_LAB,Army,1,1,Gold2,,1000,,,,,1,3,500,,,,,",
    "Cannon2,TID_CANNON,Defense,1,1,Gold2,,500,,,,,1,2,300,10,,,,",
    "Worker Building,TID_WORKER,Worker,,1,Diamonds,,250,,,,,1,2,250,,,,,",
    ",,,,2,Gold,,1000,,,,,2,,300,,,,,",
    ",,,,3,,,2000,,,,,3,,350,,,,,",
    "Hero Hall,TID_HERO_HALL,Army,,1,Gold,,4000,,1,,,7,3,600,,,,,",
    ",,,,2,,,8000,,2,,,8,,650,,,,,",
    "Gold Storage,TID_GOLD_STORAGE,Resource,,1,Elixir,,300,,,5,,1,3,400,,,,,1500",
    ",,,,2,,,750,,,15,,2,,600,,,,,3000",
  ),
  characters: csv(
    "Name,TID,VillageType,ProductionBuilding,BarrackLevel,UpgradeResource,LaboratoryLevel,UpgradeCost,UpgradeTimeH,Hitpoints,DPS,DisableProduction,EnabledBySuperLicence,IconSWF,IconExportName",
    "String,String,int,String,int,String,int,int,int,int,int,boolean,boolean,String,String",
    "Barbarian,TID_BARBARIAN,,Barrack,1,Elixir,1,100,1,45,9,,,sc/ui.sc,icon_unit_barbarian",
    ",,,,,,2,200,2,54,11,,,,",
    ",,,,,,2,,,65,14,,,,",
    "SuperBarbarian,TID_SUPER_BARBARIAN,,Barrack,1,Elixir,1,,,500,100,,TRUE,,",
    "Ghost,TID_GHOST,,Barrack,1,Elixir,1,,,1,1,TRUE,,,",
  ),
  traps: csv(
    "Name,TID,VillageType,BuildResource,BuildCost,BuildTimeH,TownHallLevel,Width,Disabled",
    "String,String,int,String,int,int,int,int,boolean",
    "Bomb,TID_BOMB,,Gold,400,,3,1,",
    ",,,,1000,1,4,,",
    "Old Trap,TID_OLD,,Gold,1,,1,1,TRUE",
  ),
  spells: csv(
    "Name,TID,ProductionBuilding,SpellForgeLevel,UpgradeResource,LaboratoryLevel,UpgradeLevelByTH,UpgradeCost,UpgradeTimeH",
    "String,String,String,int,String,int,int,int,int",
    "LightningSpell,TID_LIGHTNING,Spell Forge,1,Elixir,1,,50000,2",
    ",,,,,2,,,",
  ),
  heroes: csv(
    "Name,TID,VillageType,UpgradeResource,RequiredTownHallLevel,RequiredHeroTavernLevel,UpgradeCost,UpgradeTimeH,Hitpoints,DPS",
    "String,String,int,String,int,int,int,int,int,int",
    "Barbarian King,TID_KING,,DarkElixir,7,1,5000,2,1445,102",
    ",,,,7,1,6000,4,1500,105",
    ",,,,8,2,,,1560,108",
  ),
  pets: csv(
    "Name,TID,LaboratoryLevel,UpgradeCost,UpgradeTimeH,Hitpoints,DPS,Deprecated",
    "String,String,int,int,int,int,int,boolean",
    "PhoenixEgg,TID_EGG,1,,,1,,",
    "LASSI,TID_LASSI,1,20000,24,2700,150,",
    ",,2,,,2800,160,",
  ),
  equipment: csv(
    "Name,TID,RequiredBlacksmithLevel,UpgradeResources,UpgradeCosts,Deprecated",
    "String,String,int,String,String,boolean",
    "GiantGauntlet,TID_GAUNTLET,1,CommonOre;EpicOre,120;10,",
    ",,2,,,",
  ),
  townHallLevels: csv(
    "Name,Barrack,Cannon,Wall,Bomb",
    "String,int,int,int,int",
    "1,1,2,,",
    "2,,,25,",
    "3,2,3,50,2",
    // Blank rows up to hall 15 repeat hall 3's counts; requirements above 15 are sentinels.
    ...Array.from({ length: 12 }, (_, i) => `${i + 4},,,,`),
  ),
  globals: csv(
    "Name,NumberValue,BooleanValue",
    "String,int,boolean",
    "SPEED_UP_DIAMOND_COST_1_MIN,1,",
    "BOOSTER_BUILDERS_SPEEDUP,10,",
    "BOOSTER_BUILDERS_DURATION,3600,",
    "BOOSTER_LABORATORY_SPEEDUP,24,",
    "BOOSTER_LABORATORY_DURATION,3600,",
    "BOOSTER_PET_SHOP_SPEEDUP,24,",
    "BOOSTER_PET_SHOP_DURATION,3600,",
  ),
  resources: csv(
    "Name,IconSWF,IconExportName",
    "String,String,String",
    "Gold,sc/ui.sc,icon_gold1",
    "Medals,sc/ui.sc,war_medal_icon",
    "CommonOre,sc/ui.sc,herogear_resource_default",
  ),
};

export const tables = Object.fromEntries(
  Object.entries(rawFiles).map(([file, text]) => [file, parseSupercellCsv(text)]),
) as Tables;

export const texts = new Map([
  ["TID_BARRACK", "Barracks"],
  ["TID_LAB", "Laboratory"],
  ["TID_SPELL_FORGE", "Spell Factory"],
  ["TID_CANNON", "Cannon"],
  ["TID_WALL", "Wall"],
  ["TID_SMITHY", "Blacksmith"],
  ["TID_PET_HOUSE", "Pet House"],
  ["TID_HERO_HALL", "Hero Hall"],
  ["TID_GOLD_STORAGE", "Gold Storage"],
  ["TID_STAR_LAB", "Star Laboratory"],
  ["TID_WORKER", "Builder's Hut"],
  ["TID_BARBARIAN", "Barbarian"],
  ["TID_SUPER_BARBARIAN", "Super Barbarian"],
  ["TID_BOMB", "Bomb"],
  ["TID_LIGHTNING", "Lightning Spell"],
  ["TID_KING", "Barbarian King"],
  ["TID_LASSI", "L.A.S.S.I"],
  ["TID_GAUNTLET", "Giant Gauntlet"],
]);
