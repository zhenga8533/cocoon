import { z } from "zod";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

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
});
export type EquipmentPlan = z.infer<typeof EquipmentPlan>;

const DEFAULTS: EquipmentPlan = {
  pieces: {},
  warsPerWeek: 2,
  warResult: "win",
  other: { shinyOre: 0, glowyOre: 0, starryOre: 0 },
};

interface EquipmentPlanState extends EquipmentPlan {
  set(changes: Partial<EquipmentPlan>): void;
}

/** The equipment ore planner's levels and income, kept in this browser. */
export const useEquipmentPlan = create<EquipmentPlanState>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      set: (changes) => set(changes),
    }),
    {
      name: "cocoon:equipment",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ pieces, warsPerWeek, warResult, other }) => ({
        pieces,
        warsPerWeek,
        warResult,
        other,
      }),
      // Start over from the defaults when what's stored doesn't parse.
      merge(persisted, current) {
        const parsed = EquipmentPlan.safeParse(persisted);
        return parsed.success ? { ...current, ...parsed.data } : current;
      },
    },
  ),
);
