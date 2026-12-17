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
});
export type PlayerItem = z.infer<typeof PlayerItem>;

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
  clan: z
    .object({
      tag: z.string(),
      name: z.string(),
      clanLevel: z.number().int(),
      badgeUrls: IconUrls.optional(),
    })
    .optional(),
  league: z.object({ id: z.number(), name: z.string(), iconUrls: IconUrls }).optional(),
  heroes: PlayerItem.array().default([]),
  heroEquipment: PlayerItem.array().default([]),
  troops: PlayerItem.array().default([]),
  spells: PlayerItem.array().default([]),
});
export type Player = z.infer<typeof Player>;
