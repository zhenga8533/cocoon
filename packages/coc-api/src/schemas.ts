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
