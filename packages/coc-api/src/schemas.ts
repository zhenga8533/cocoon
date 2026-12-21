import { z } from "zod";

/**
 * The subset of the official API's player response that Cocoon uses. Unknown fields are stripped,
 * so the Worker only passes on what the client is typed to receive.
 */
const IconUrls = z.object({
  tiny: z.string().optional(),
  small: z.string().optional(),
  medium: z.string().optional(),
  large: z.string().optional(),
});

export const PlayerItem = z.object({
  name: z.string(),
  level: z.number().int(),
  maxLevel: z.number().int(),
  village: z.enum(["home", "builderBase", "clanCapital"]).or(z.string()),
  /** True on boosted super troops; the API leaves it out on the rest. */
  superTroopIsActive: z.boolean().optional(),
});
export type PlayerItem = z.infer<typeof PlayerItem>;

export const PlayerHero = PlayerItem.extend({
  /** The equipment the hero has on. */
  equipment: PlayerItem.array().optional(),
});
export type PlayerHero = z.infer<typeof PlayerHero>;

const League = z.object({ id: z.number(), name: z.string(), iconUrls: IconUrls.optional() });

export const PlayerAchievement = z.object({
  name: z.string(),
  stars: z.number().int(),
  value: z.number(),
  target: z.number(),
  info: z.string().optional(),
  village: z.string().optional(),
});

export const Player = z.object({
  tag: z.string(),
  name: z.string(),
  expLevel: z.number().int(),
  townHallLevel: z.number().int(),
  townHallWeaponLevel: z.number().int().optional(),
  builderHallLevel: z.number().int().optional(),
  trophies: z.number().int(),
  bestTrophies: z.number().int(),
  warStars: z.number().int().optional(),
  attackWins: z.number().int().optional(),
  defenseWins: z.number().int().optional(),
  builderBaseTrophies: z.number().int().optional(),
  bestBuilderBaseTrophies: z.number().int().optional(),
  donations: z.number().int().optional(),
  donationsReceived: z.number().int().optional(),
  clanCapitalContributions: z.number().int().optional(),
  /** The player's rank in their clan: member, admin (elder), coLeader or leader. */
  role: z.string().optional(),
  warPreference: z.string().optional(),
  clan: z
    .object({
      tag: z.string(),
      name: z.string(),
      clanLevel: z.number().int(),
      badgeUrls: IconUrls.optional(),
    })
    .optional(),
  league: League.optional(),
  leagueTier: League.optional(),
  builderBaseLeague: League.optional(),
  labels: z.array(z.object({ id: z.number(), name: z.string(), iconUrls: IconUrls })).default([]),
  achievements: PlayerAchievement.array().default([]),
  heroes: PlayerHero.array().default([]),
  heroEquipment: PlayerItem.array().default([]),
  troops: PlayerItem.array().default([]),
  spells: PlayerItem.array().default([]),
});
export type Player = z.infer<typeof Player>;

const Label = z.object({ id: z.number(), name: z.string(), iconUrls: IconUrls });
const Named = z.object({ id: z.number(), name: z.string() });

/** One member, as the clan's member list gives them. */
export const ClanMember = z.object({
  tag: z.string(),
  name: z.string(),
  role: z.string().optional(),
  townHallLevel: z.number().int().optional(),
  expLevel: z.number().int(),
  league: League.optional(),
  leagueTier: League.optional(),
  trophies: z.number().int(),
  builderBaseTrophies: z.number().int().optional(),
  clanRank: z.number().int(),
  previousClanRank: z.number().int().optional(),
  donations: z.number().int(),
  donationsReceived: z.number().int(),
});
export type ClanMember = z.infer<typeof ClanMember>;

/** What a clan search gives for each clan: everything but the member list. */
export const ClanSummary = z.object({
  tag: z.string(),
  name: z.string(),
  /** open, inviteOnly or closed. */
  type: z.string().optional(),
  description: z.string().optional(),
  location: z.object({ id: z.number(), name: z.string() }).optional(),
  chatLanguage: z.object({ id: z.number(), name: z.string() }).optional(),
  isFamilyFriendly: z.boolean().optional(),
  badgeUrls: IconUrls.optional(),
  clanLevel: z.number().int(),
  clanPoints: z.number().int().optional(),
  clanBuilderBasePoints: z.number().int().optional(),
  clanCapitalPoints: z.number().int().optional(),
  capitalLeague: Named.optional(),
  warLeague: Named.optional(),
  requiredTrophies: z.number().int().optional(),
  requiredBuilderBaseTrophies: z.number().int().optional(),
  requiredTownhallLevel: z.number().int().optional(),
  /** always, moreThanOncePerWeek, oncePerWeek, lessThanOncePerWeek, never or unknown. */
  warFrequency: z.string().optional(),
  warWinStreak: z.number().int().optional(),
  warWins: z.number().int().optional(),
  /** Only when the war log is public. */
  warTies: z.number().int().optional(),
  warLosses: z.number().int().optional(),
  isWarLogPublic: z.boolean().optional(),
  members: z.number().int(),
  labels: Label.array().default([]),
});
export type ClanSummary = z.infer<typeof ClanSummary>;

export const Clan = ClanSummary.extend({
  memberList: ClanMember.array().default([]),
  clanCapital: z
    .object({
      capitalHallLevel: z.number().int().optional(),
      /** The districts the clan has opened, Capital Peak among them, with their hall levels. */
      districts: z
        .object({ id: z.number().int(), name: z.string(), districtHallLevel: z.number().int() })
        .array()
        .default([]),
    })
    .optional(),
});
export type Clan = z.infer<typeof Clan>;

export const ClanSearch = z.object({ items: ClanSummary.array() });

/** One attack in a war. */
export const WarAttack = z.object({
  attackerTag: z.string(),
  defenderTag: z.string(),
  stars: z.number().int(),
  destructionPercentage: z.number(),
  order: z.number().int(),
  duration: z.number().int().optional(),
});
export type WarAttack = z.infer<typeof WarAttack>;

export const WarMember = z.object({
  tag: z.string(),
  name: z.string(),
  /** The war API spells it with a small h. */
  townhallLevel: z.number().int(),
  mapPosition: z.number().int(),
  attacks: WarAttack.array().default([]),
  opponentAttacks: z.number().int().default(0),
  bestOpponentAttack: WarAttack.optional(),
});
export type WarMember = z.infer<typeof WarMember>;

export const WarClan = z.object({
  tag: z.string().optional(),
  name: z.string().optional(),
  badgeUrls: IconUrls.optional(),
  clanLevel: z.number().int().optional(),
  attacks: z.number().int().default(0),
  stars: z.number().int().default(0),
  destructionPercentage: z.number().default(0),
  expEarned: z.number().int().optional(),
  members: WarMember.array().default([]),
});
export type WarClan = z.infer<typeof WarClan>;

/**
 * A clan's current war. Outside a war only `state` ("notInWar") is set. Times are in the API's
 * compact form, e.g. "20261220T120000.000Z".
 */
export const ClanWar = z.object({
  /** notInWar, preparation, inWar or warEnded. */
  state: z.string(),
  teamSize: z.number().int().optional(),
  attacksPerMember: z.number().int().optional(),
  battleModifier: z.string().optional(),
  preparationStartTime: z.string().optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  clan: WarClan.optional(),
  opponent: WarClan.optional(),
});
export type ClanWar = z.infer<typeof ClanWar>;

/** A finished war in the clan's war log. League wars have no result and no opponent name. */
export const WarLogEntry = z.object({
  /** win, lose or tie; absent for Clan War League rounds. */
  result: z.string().nullish(),
  endTime: z.string(),
  teamSize: z.number().int(),
  attacksPerMember: z.number().int().optional(),
  battleModifier: z.string().optional(),
  clan: WarClan.omit({ members: true }),
  opponent: WarClan.omit({ members: true }),
});
export type WarLogEntry = z.infer<typeof WarLogEntry>;

export const WarLog = z.object({ items: WarLogEntry.array() });

/** A clan in a Clan War League group, with the members it signed up. */
export const LeagueClan = z.object({
  tag: z.string(),
  name: z.string(),
  clanLevel: z.number().int(),
  badgeUrls: IconUrls.nullish(),
  /** The league API spells it with a capital H, unlike wars. */
  members: z
    .object({ tag: z.string(), name: z.string(), townHallLevel: z.number().int() })
    .array()
    .default([]),
});
export type LeagueClan = z.infer<typeof LeagueClan>;

/**
 * A clan's Clan War League group: the eight clans and, for each round, the tags of its four
 * wars. Rounds not drawn yet have the tag "#0".
 */
export const LeagueGroup = z.object({
  /** preparation, inWar or ended. */
  state: z.string(),
  /** The month, e.g. "2026-12". */
  season: z.string().nullish(),
  clans: LeagueClan.array().default([]),
  rounds: z
    .object({ warTags: z.string().array().default([]) })
    .array()
    .default([]),
});
export type LeagueGroup = z.infer<typeof LeagueGroup>;

export const RaidMember = z.object({
  tag: z.string(),
  name: z.string(),
  attacks: z.number().int(),
  attackLimit: z.number().int(),
  bonusAttackLimit: z.number().int().default(0),
  capitalResourcesLooted: z.number().int(),
});
export type RaidMember = z.infer<typeof RaidMember>;

/** One district of a raided capital. Each attack's detail is left out. */
export const RaidDistrict = z.object({
  id: z.number().int(),
  name: z.string(),
  districtHallLevel: z.number().int(),
  destructionPercent: z.number(),
  stars: z.number().int(),
  attackCount: z.number().int(),
  totalLooted: z.number().int(),
});
export type RaidDistrict = z.infer<typeof RaidDistrict>;

export const RaidClan = z.object({
  tag: z.string(),
  name: z.string(),
  level: z.number().int(),
  badgeUrls: IconUrls.nullish(),
});
export type RaidClan = z.infer<typeof RaidClan>;

const raidLogFields = {
  attackCount: z.number().int(),
  districtCount: z.number().int(),
  districtsDestroyed: z.number().int(),
  districts: RaidDistrict.array().default([]),
};

/** A capital the clan raided. */
export const RaidAttack = z.object({ defender: RaidClan, ...raidLogFields });
export type RaidAttack = z.infer<typeof RaidAttack>;

/** A clan that raided this clan's capital. */
export const RaidDefense = z.object({ attacker: RaidClan, ...raidLogFields });
export type RaidDefense = z.infer<typeof RaidDefense>;

/** One raid weekend. Times are in the API's compact form. */
export const RaidSeason = z.object({
  /** ongoing or ended. */
  state: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  capitalTotalLoot: z.number().int(),
  /** Capitals the clan fully destroyed plus raids that fully destroyed its own. */
  raidsCompleted: z.number().int(),
  totalAttacks: z.number().int(),
  enemyDistrictsDestroyed: z.number().int(),
  offensiveReward: z.number().int(),
  defensiveReward: z.number().int(),
  /** Only the members who raided. */
  members: RaidMember.array().default([]),
  attackLog: RaidAttack.array().default([]),
  defenseLog: RaidDefense.array().default([]),
});
export type RaidSeason = z.infer<typeof RaidSeason>;

export const RaidSeasons = z.object({ items: RaidSeason.array() });

/** The answer to a player API token check: `status` is "ok" or "invalid". */
export const VerifyTokenResult = z.object({
  tag: z.string(),
  status: z.string(),
});
export type VerifyTokenResult = z.infer<typeof VerifyTokenResult>;
