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
  clanCapital: z.object({ capitalHallLevel: z.number().int().optional() }).optional(),
});
export type Clan = z.infer<typeof Clan>;

export const ClanSearch = z.object({ items: ClanSummary.array() });
