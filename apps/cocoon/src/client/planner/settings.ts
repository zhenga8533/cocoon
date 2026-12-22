import type { PlanOptions } from "@cocoon/core";
import type { Village } from "@cocoon/game-data";
import {
  type BuilderBaseSettings,
  GOLD_PASS_STEPS,
  type PlanSettings,
} from "../../shared/planSettings";

export {
  BUDGETED,
  BuilderBaseSettings,
  GOLD_PASS_STEPS,
  PlanSettings,
} from "../../shared/planSettings";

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
    ...(settings.helperLevels
      ? {
          helperLevels: Object.fromEntries(
            Object.entries(settings.helperLevels).map(([id, level]) => [Number(id), level]),
          ),
        }
      : {}),
    ...(settings.budgetOn && settings.budget ? { budget: settings.budget } : {}),
  };
}

/** Settings for either village's plan: the home village's, or the Builder Base's own. */
export type VillagePlanSettings = PlanSettings & BuilderBaseSettings;

/** The settings for one of a saved village's plans: the Builder Base keeps its own. */
export const settingsFor = (settings: PlanSettings, village: Village): VillagePlanSettings =>
  village === "home" ? settings : (settings.builderBase ?? {});

/** The plan options for one of a saved village's plans. */
export function planOptionsFor(settings: PlanSettings, village: Village): PlanOptions {
  if (village === "home") return toPlanOptions(settings);
  const bb: BuilderBaseSettings = settings.builderBase ?? {};
  return {
    village,
    ...(bb.builders ? { builders: bb.builders } : {}),
    ...(bb.targetTownHall ? { targetTownHall: bb.targetTownHall } : {}),
    strategy: bb.strategy ?? "max",
    clockTower: bb.clockTower ?? true,
    clockTowerPotions: bb.clockTowerPotions ?? 0,
  };
}

/**
 * The changes to a saved village's settings for changes to one of its plans' settings. Builder
 * Base changes go under `builderBase`; a change to `undefined` clears that setting.
 */
export function settingsChangesFor(
  settings: PlanSettings,
  village: Village,
  changes: Partial<VillagePlanSettings>,
): Partial<PlanSettings> {
  if (village === "home") return changes;
  const merged: Record<string, unknown> = { ...settings.builderBase };
  for (const key of [
    "builders",
    "targetTownHall",
    "strategy",
    "clockTower",
    "clockTowerPotions",
  ] as const) {
    if (key in changes) merged[key] = changes[key];
  }
  for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key];
  return { builderBase: merged as BuilderBaseSettings };
}
