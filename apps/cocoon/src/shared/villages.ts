import { VillageExport } from "@cocoon/core";
import { z } from "zod";
import { PlanSettings } from "./planSettings";

/** Most villages one account syncs; a player has a handful of accounts at most. */
export const MAX_SYNCED_VILLAGES = 25;

/** A saved village as it is synced: what the browser keeps, plus when it last changed. */
export const SyncedVillage = z.object({
  id: z.string().min(1).max(20),
  label: z.string().max(100),
  savedAt: z.string().max(40),
  /** When it last changed, in ms since the epoch. */
  updatedAt: z.number().int().nonnegative(),
  village: VillageExport,
  settings: PlanSettings.optional(),
});
export type SyncedVillage = z.infer<typeof SyncedVillage>;

/** One device's villages, sent to be merged with the account's; answered with the merge. */
export const VillageSync = z.object({
  villages: SyncedVillage.array().max(MAX_SYNCED_VILLAGES),
  /** Villages removed on this device, by id, with when (ms since the epoch). */
  removed: z
    .record(z.string().max(20), z.number().int().nonnegative())
    .refine((removed) => Object.keys(removed).length <= 500, "Too many removed villages."),
});
export type VillageSync = z.infer<typeof VillageSync>;
