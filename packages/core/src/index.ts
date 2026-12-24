export {
  type ActivityCounters,
  type ActivityDay,
  COUNTER_KEYS,
  clanGamesPoints,
  clanGamesWindow,
  counterGain,
  type DonationSeason,
  dayKey,
  donationSeasons,
  GAMES_ACHIEVEMENT,
  latestClanGames,
  memberCounters,
  mergeCounters,
  playedBetween,
  playerCounters,
} from "./activity";
export { type Agenda, type AgendaVillage, agendaOf, type NextUp, nextUp } from "./agenda";
export {
  ARMY_GROUPS,
  type ArmyGroup,
  type ArmyRoom,
  type ArmySlot,
  armyCapacity,
  armyHousing,
  armyLink,
  armyUnits,
  formatArmyCode,
  housingAt,
  isSpellGroup,
  parseArmyCode,
  SEASONAL_GROUPS,
  seasonalItems,
  superTroopItems,
  superTroopKinds,
} from "./army";
export {
  type CapitalProgress,
  capitalProgress,
  capitalUnitLevel,
  type DistrictProgress,
} from "./capital";
export { type ClanMemberLike, clanTotals, type TownHallCount, townHallMix } from "./clan";
export { addEither, addLevelCost, type EitherCost, type SplitCost } from "./cost";
export {
  type Arc,
  arcOf,
  type Coverage,
  type Defense,
  defenseOf,
  facingOf,
  layoutCoverage,
  modeOf,
  type Reach,
  reaches,
  type SkipReason,
} from "./coverage";
export { formatDuration } from "./duration";
export {
  addOre,
  equipmentByHero,
  equipmentLevelsOf,
  type HeroEquipment,
  noOre,
  ORES,
  type Ore,
  type OreAmounts,
  oreToLevel,
  oreWeeks,
  unitLevelOf,
  type WarResult,
  warOrePerWeek,
} from "./equipment";
export { gemsForResource, gemsOnScale, gemsToFinish } from "./gems";
export { type GenerateOptions, generateLayout, type LayoutRole, layoutRole } from "./generate";
export { type MemberWarStats, memberWarStats, type RecordedWarLike } from "./history";
export {
  decodeLayout,
  encodeLayout,
  FACING_STEP,
  fits,
  LAYOUT_SIZE,
  type Layout,
  type LayoutPiece,
  layoutLevel,
  layoutMerges,
  layoutPieces,
  layoutStages,
  layoutVillage,
  occupancy,
  type Placement,
  placedCounts,
  type StageCap,
  type StageRules,
  stageOf,
  stagePieces,
  stageRules,
  tidyLayout,
} from "./layout";
export { type GameLayoutLink, readGameLayoutLink } from "./layoutLink";
export {
  LEAGUE_WIN_BONUS,
  type LeagueSide,
  type LeagueStanding,
  type LeagueWarScore,
  leagueStandings,
} from "./league";
export { fromLegacyId } from "./legacyIds";
export {
  availableLoot,
  fullStorage,
  hallDifferencePercent,
  type LootAmounts,
  type VillageLoot,
  warLoot,
} from "./loot";
export {
  applyMagicItems,
  MAGIC_ITEM_ORDER,
  MAGIC_ITEMS,
  type MagicItem,
  type MagicTask,
} from "./magicItems";
export {
  type BoostSource,
  BUILDER_CATEGORIES,
  CATEGORIES,
  type Category,
  categoryOf,
  type ItemCopies,
  type ItemPlan,
  maxLevelAt,
  type Plan,
  type PlanBoost,
  type PlanClockTower,
  PlanError,
  type PlannedTask,
  type PlanOptions,
  planVillage,
  poolOf,
  profileRush,
  type ResourceTotals,
  type RushCheck,
  type RushProfile,
  type Strategy,
  sumTotals,
  type Totals,
  type TownHallStep,
  townHallLevelOf,
} from "./planner";
export {
  type ProfileInput,
  type ProfileUnit,
  profileProgress,
  type UnitGroup,
  type UnitProgress,
  type VillageProgress,
} from "./profile";
export { capitalsDestroyed, nextRaidWeekend, type Raider, raidParticipation } from "./raid";
export { createSampleVillage } from "./sampleVillage";
export {
  type Clock,
  createClock,
  POOLS,
  type Pool,
  type PoolSchedule,
  type Schedule,
  type ScheduledUpgrade,
  type ScheduleOptions,
  type Speedup,
  scheduleUpgrades,
  type UpgradeTask,
  type WorkerSchedule,
} from "./scheduler";
export { earthquakeShare, spellHitDamage, type ZapQuake, zapQuake } from "./spells";
export { mergeSynced, pruneRemoved, type Synced, type SyncState } from "./sync";
export { encodeTag, isValidTag, normalizeTag, TAG_ALPHABET } from "./tag";
export {
  type AvailableUpgrade,
  advanceVillage,
  availableUpgrades,
  exportTime,
  type FinishedUpgrade,
  finishUpgrade,
  type StartOptions,
  startUpgrade,
  TrackerError,
  type UnderwayUpgrade,
  upgradesUnderway,
  type WorkerStatus,
  workerStatus,
} from "./tracker";
export {
  type ParseResult,
  parseVillageExport,
  summarizeVillageExport,
  VillageExport,
  type VillageExportItem,
  type VillageExportSummary,
} from "./villageExport";
export {
  buildersOf,
  copiesAllowed,
  copiesOwned,
  EXPORT_LISTS,
  type ExportList,
  hallLevelOf,
  hallOf,
  isHall,
  isSupercharging,
  isWall,
  type MergeUse,
  mergedAtMax,
  mergeUsesOf,
} from "./villages";
export { type WallCost, type WallCounts, wallCountsOf, wallUpgradeCost } from "./walls";
export {
  memberWarStatus,
  orientWar,
  parseApiTime,
  type WarMemberLike,
  warAttacks,
  warOutcome,
  warRecord,
} from "./war";
export {
  bestAssignment,
  expectedStars,
  type PlanAttacker,
  type PlanBase,
  type PlannedAttack,
  planNextAttacks,
} from "./warPlan";
