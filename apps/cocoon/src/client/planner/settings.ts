import { MAGIC_ITEM_ORDER, type MagicItem, type PlanOptions } from "@cocoon/core";
import { z } from "zod";

/** Resources the planner can budget; the ones income is earned in. */
export const BUDGETED = ["gold", "elixir", "darkElixir"] as const;

/** Gold Pass builder and research boosts, in percent. */
export const GOLD_PASS_STEPS = [0, 10, 15, 20] as const;

const count = z.number().int().min(0).max(999);
const amount = z.number().min(0).max(1e12);

/** A player's choices for one village's plan, as stored in the browser. */
export const PlanSettings = z.object({
  /** Builder count, when it differs from the village's huts. */
  builders: z.number().int().min(1).max(10).optional(),
  targetTownHall: z.number().int().min(1).max(99).optional(),
  strategy: z.enum(["max", "rush"]).optional(),
  goldPass: z.object({ builder: z.number(), research: z.number() }).partial().optional(),
  potions: z.object({ builder: count, lab: count, petHouse: count }).partial().optional(),
  magicItems: z
    .partialRecord(z.enum(MAGIC_ITEM_ORDER as [MagicItem, ...MagicItem[]]), count)
    .optional(),
  budgetOn: z.boolean().optional(),
  budget: z
    .partialRecord(z.enum(BUDGETED), z.object({ stored: amount, perDay: amount }))
    .optional(),
});
export type PlanSettings = z.infer<typeof PlanSettings>;

const percent = (value: number | undefined) =>
  GOLD_PASS_STEPS.includes((value ?? 0) as (typeof GOLD_PASS_STEPS)[number])
    ? (value ?? 0) / 100
    : 0;

export function toPlanOptions(settings: PlanSettings = {}): PlanOptions {
  return {
    ...(settings.builders ? { builders: settings.builders } : {}),
    ...(settings.targetTownHall ? { targetTownHall: settings.targetTownHall } : {}),
    strategy: settings.strategy ?? "max",
    timeReduction: {
      builder: percent(settings.goldPass?.builder),
      lab: percent(settings.goldPass?.research),
    },
    potions: settings.potions ?? {},
    magicItems: settings.magicItems ?? {},
    ...(settings.budgetOn && settings.budget ? { budget: settings.budget } : {}),
  };
}
