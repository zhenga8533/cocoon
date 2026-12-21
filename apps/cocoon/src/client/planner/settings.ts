import type { PlanOptions } from "@cocoon/core";
import { GOLD_PASS_STEPS, type PlanSettings } from "../../shared/planSettings";

export { BUDGETED, GOLD_PASS_STEPS, PlanSettings } from "../../shared/planSettings";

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
    helpers: settings.helpers ?? true,
    ...(settings.budgetOn && settings.budget ? { budget: settings.budget } : {}),
  };
}
