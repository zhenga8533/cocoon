import { z } from "zod";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { deviceStorage, followOtherTabs } from "./deviceStorage";
import { useVillages } from "./villages";

const Level = z.number().int().min(0).max(99);
const Amount = z.number().int().min(0).max(1_000_000);

export const EquipmentPlan = z.object({
  /** Each piece's level now and the level wanted, by equipment key. */
  pieces: z.record(
    z.string().regex(/^[a-z0-9-]{1,60}$/),
    z.object({ current: Level, target: Level }),
  ),
  warsPerWeek: z.number().min(0).max(7),
  warResult: z.enum(["win", "draw", "lose"]),
  /** Ore a week from anything but wars: Star Bonuses, the Trader, events. */
  other: z.object({ shinyOre: Amount, glowyOre: Amount, starryOre: Amount }),
  /** `savedAt` of the export the levels were taken from, so a newer import refreshes them. */
  loadedFrom: z.string().max(40).optional(),
});
export type EquipmentPlan = z.infer<typeof EquipmentPlan>;

export const DEFAULT_EQUIPMENT_PLAN: EquipmentPlan = {
  pieces: {},
  warsPerWeek: 2,
  warResult: "win",
  other: { shinyOre: 0, glowyOre: 0, starryOre: 0 },
};

/** The plan kept when no saved village is picked. */
export const NO_VILLAGE = "none";

interface EquipmentPlanState {
  /** A plan per saved village, by its id, and one under `NO_VILLAGE`. */
  plans: Record<string, EquipmentPlan>;
  set(id: string, changes: Partial<EquipmentPlan>): void;
}

/** Only the plans whose village is still saved. */
const keepSaved = (plans: Record<string, EquipmentPlan>, villages: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(plans).filter(([id]) => id === NO_VILLAGE || villages[id]));

/** The equipment ore planner's levels, goals and income, kept in this browser. */
export const useEquipmentPlans = create<EquipmentPlanState>()(
  persist(
    (set) => ({
      plans: {},
      set: (id, changes) =>
        set(({ plans }) => ({
          plans: { ...plans, [id]: { ...DEFAULT_EQUIPMENT_PLAN, ...plans[id], ...changes } },
        })),
    }),
    {
      name: "cocoon:equipment",
      version: 2,
      storage: deviceStorage,
      partialize: ({ plans }) => ({ plans }),
      // Version 1 kept one plan for every village: it goes to the one opened last.
      migrate: (persisted, version) =>
        version < 2
          ? { plans: { [useVillages.getState().currentId ?? NO_VILLAGE]: persisted } }
          : persisted,
      // Leave out plans that don't parse, and those of villages since removed.
      merge(persisted, current) {
        const stored = (persisted as { plans?: Record<string, unknown> } | undefined)?.plans ?? {};
        const plans: Record<string, EquipmentPlan> = {};
        for (const [id, plan] of Object.entries(stored)) {
          const parsed = EquipmentPlan.safeParse(plan);
          if (parsed.success) plans[id] = parsed.data;
        }
        return { ...current, plans: keepSaved(plans, useVillages.getState().villages) };
      },
    },
  ),
);

followOtherTabs(useEquipmentPlans);

// A removed village takes its plan with it.
useVillages.subscribe(({ villages }, previous) => {
  if (Object.keys(previous.villages).every((id) => villages[id])) return;
  useEquipmentPlans.setState(({ plans }) => ({ plans: keepSaved(plans, villages) }));
});
