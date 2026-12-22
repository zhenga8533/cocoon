import { VillageExport } from "@cocoon/core";
import { z } from "zod";
import { EquipmentPlan, NO_VILLAGE, useEquipmentPlans } from "./equipmentPlan";
import { SavedLayout, useLayouts } from "./layouts";
import { PlanSettings } from "./planner/settings";
import { changeTime, type SavedVillage, useVillages } from "./villages";

const BackupVillage = z.object({
  id: z.string().min(1).max(20),
  label: z.string().max(100),
  savedAt: z.string().max(40),
  updatedAt: z.number().int().nonnegative(),
  village: VillageExport,
  settings: PlanSettings.optional(),
});

/** Everything a player made in Cocoon, as kept in a backup file. */
export const Backup = z.object({
  app: z.literal("cocoon"),
  version: z.literal(1),
  savedAt: z.string().max(40),
  villages: BackupVillage.array().max(200),
  layouts: SavedLayout.array().max(2000),
  /** Equipment ore plans, by village id. */
  equipment: z.record(z.string().max(20), EquipmentPlan),
});
export type Backup = z.infer<typeof Backup>;

/** The parts of the stores a backup covers. */
export interface Kept {
  villages: Record<string, SavedVillage>;
  removed: Record<string, number>;
  layouts: Record<string, SavedLayout>;
  plans: Record<string, EquipmentPlan>;
}

export function kept(): Kept {
  const { villages, removed } = useVillages.getState();
  return {
    villages,
    removed,
    layouts: useLayouts.getState().layouts,
    plans: useEquipmentPlans.getState().plans,
  };
}

export const createBackup = ({ villages, layouts, plans }: Kept, now = new Date()): Backup => ({
  app: "cocoon",
  version: 1,
  savedAt: now.toISOString(),
  villages: Object.values(villages),
  layouts: Object.values(layouts),
  equipment: plans,
});

export function parseBackup(text: string): { backup: Backup } | { error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { error: "This file isn't a Cocoon backup." };
  }
  const head = z.object({ app: z.literal("cocoon"), version: z.number() }).safeParse(json);
  if (!head.success) return { error: "This file isn't a Cocoon backup." };
  if (head.data.version > 1) {
    return { error: "This backup is from a newer Cocoon. Refresh the page and try again." };
  }
  const parsed = Backup.safeParse(json);
  return parsed.success
    ? { backup: parsed.data }
    : { error: "This backup is damaged: some of it can't be read." };
}

/** How many of one kind of thing a restore adds, replaces with a newer copy, or leaves alone. */
export interface RestoreCount {
  added: number;
  updated: number;
  same: number;
}

export interface Restore {
  result: Kept;
  villages: RestoreCount;
  layouts: RestoreCount;
  goals: RestoreCount;
}

const hasGoals = (plan: EquipmentPlan | undefined) =>
  plan !== undefined && Object.values(plan.pieces).some((p) => p.target > p.current);

/**
 * What restoring a backup would leave: nothing is deleted, and of two copies of a village or
 * layout the newer one stays. Ore goals carry no time, so goals already here stay.
 */
export function planRestore(current: Kept, backup: Backup, now = Date.now()): Restore {
  const none = (): RestoreCount => ({ added: 0, updated: 0, same: 0 });
  const counts = { villages: none(), layouts: none(), goals: none() };
  const villages = { ...current.villages };
  const removed = { ...current.removed };
  for (const { settings, ...rest } of backup.villages) {
    const theirs: SavedVillage = { ...rest, ...(settings ? { settings } : {}) };
    const ours = villages[theirs.id];
    if (ours && ours.updatedAt >= theirs.updatedAt) {
      counts.villages.same += 1;
      continue;
    }
    counts.villages[ours ? "updated" : "added"] += 1;
    // Removed since the backup: bringing it back is the newest change, or a sync would undo it.
    const wasRemoved = removed[theirs.id] !== undefined;
    const updatedAt = changeTime({ villages: {}, removed }, theirs.id, now);
    delete removed[theirs.id];
    villages[theirs.id] = wasRemoved ? { ...theirs, updatedAt } : theirs;
  }
  const layouts = { ...current.layouts };
  for (const theirs of backup.layouts) {
    const ours = layouts[theirs.id];
    if (ours && ours.updatedAt >= theirs.updatedAt) {
      counts.layouts.same += 1;
      continue;
    }
    counts.layouts[ours ? "updated" : "added"] += 1;
    layouts[theirs.id] = theirs;
  }
  const plans = { ...current.plans };
  for (const [id, theirs] of Object.entries(backup.equipment)) {
    if (!hasGoals(theirs) || (id !== NO_VILLAGE && !villages[id])) continue;
    if (hasGoals(plans[id])) {
      counts.goals.same += 1;
      continue;
    }
    counts.goals.added += 1;
    plans[id] = theirs;
  }
  return { result: { villages, removed, layouts, plans }, ...counts };
}

/** Puts a planned restore in place. */
export function applyRestore({ result }: Restore): void {
  useVillages.setState((state) => ({
    villages: result.villages,
    removed: result.removed,
    // Undo steps belong to the copy they were made on.
    history: Object.fromEntries(
      Object.entries(state.history).filter(([id]) => result.villages[id] === state.villages[id]),
    ),
    currentId: state.currentId ?? Object.keys(result.villages)[0] ?? null,
  }));
  useLayouts.setState({ layouts: result.layouts });
  useEquipmentPlans.setState({ plans: result.plans });
}
