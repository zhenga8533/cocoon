import { MAGIC_ITEM_ORDER, type MagicItem } from "@cocoon/core";
import { z } from "zod";

/** Resources the planner can budget; the ones income is earned in. */
export const BUDGETED = ["gold", "elixir", "darkElixir"] as const;

/** Gold Pass builder and research boosts, in percent. */
export const GOLD_PASS_STEPS = [0, 10, 15, 20] as const;

const count = z.number().int().min(0).max(999);
const amount = z.number().min(0).max(1e12);

const goal = {
  /** Builder count, when it differs from the village's. */
  builders: z.number().int().min(1).max(10).optional(),
  /** The hall to plan up to: the Town Hall, or on the Builder Base the Builder Hall. */
  targetTownHall: z.number().int().min(1).max(99).optional(),
  strategy: z.enum(["max", "rush"]).optional(),
};

/** The Builder Base's plan: its goal, builders and Clock Tower. */
export const BuilderBaseSettings = z.object({
  ...goal,
  /** Use the Clock Tower's free boost each time it's ready; on unless turned off. */
  clockTower: z.boolean().optional(),
  clockTowerPotions: count.optional(),
});
export type BuilderBaseSettings = z.infer<typeof BuilderBaseSettings>;

/** A player's choices for one village's plan, as stored in the browser and synced. */
export const PlanSettings = z.object({
  ...goal,
  goldPass: z.object({ builder: z.number(), research: z.number() }).partial().optional(),
  potions: z.object({ builder: count, lab: count, petHouse: count }).partial().optional(),
  magicItems: z
    .partialRecord(z.enum(MAGIC_ITEM_ORDER as [MagicItem, ...MagicItem[]]), count)
    .optional(),
  budgetOn: z.boolean().optional(),
  /** Put the village's helpers to work each day; on unless turned off. */
  helpers: z.boolean().optional(),
  /** Helper levels by helper id, in place of the village export's; 0 for none. */
  helperLevels: z.record(z.string().regex(/^\d+$/), z.number().int().min(0).max(99)).optional(),
  budget: z
    .partialRecord(z.enum(BUDGETED), z.object({ stored: amount, perDay: amount }))
    .optional(),
  builderBase: BuilderBaseSettings.optional(),
});
export type PlanSettings = z.infer<typeof PlanSettings>;
