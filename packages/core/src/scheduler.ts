export interface UpgradeTask {
  id: string;
  durationSeconds: number;
}

export type ScheduledUpgrade<T extends UpgradeTask = UpgradeTask> = T & {
  builder: number;
  startSeconds: number;
  endSeconds: number;
};

export interface BuilderSchedule<T extends UpgradeTask = UpgradeTask> {
  builder: number;
  upgrades: ScheduledUpgrade<T>[];
  freeAtSeconds: number;
}

export interface Schedule<T extends UpgradeTask = UpgradeTask> {
  builders: BuilderSchedule<T>[];
  /** When the last builder finishes, in seconds from now. */
  makespanSeconds: number;
}

export interface ScheduleOptions {
  builders: number;
  /** Seconds until each builder finishes its current upgrade. Missing entries mean idle now. */
  busyUntilSeconds?: readonly number[];
}

/**
 * Assigns upgrades to builders with the Longest Processing Time rule: longest upgrade first, each to
 * the builder that frees up earliest. LPT is within 4/3 of the optimal finish time, is fast, and
 * matches what experienced players do by hand ("start the long ones first").
 *
 * This is the baseline. Resource income, boosts and upgrade prerequisites come later as extra
 * constraints on the same interface.
 */
export function scheduleUpgrades<T extends UpgradeTask>(
  tasks: readonly T[],
  { builders, busyUntilSeconds = [] }: ScheduleOptions,
): Schedule<T> {
  if (!Number.isInteger(builders) || builders < 1) {
    throw new RangeError(`builders must be a positive integer, got ${builders}`);
  }
  for (const task of tasks) {
    if (!Number.isFinite(task.durationSeconds) || task.durationSeconds < 0) {
      throw new RangeError(`task ${task.id} has an invalid duration ${task.durationSeconds}`);
    }
  }

  const schedule: BuilderSchedule<T>[] = Array.from({ length: builders }, (_, builder) => ({
    builder,
    upgrades: [],
    freeAtSeconds: Math.max(0, busyUntilSeconds[builder] ?? 0),
  }));

  // Stable order: longest first, then by id so equal inputs always give equal schedules.
  const ordered = [...tasks].sort(
    (a, b) => b.durationSeconds - a.durationSeconds || a.id.localeCompare(b.id),
  );

  for (const task of ordered) {
    let next = schedule[0] as BuilderSchedule<T>;
    for (const candidate of schedule) {
      if (candidate.freeAtSeconds < next.freeAtSeconds) next = candidate;
    }
    const startSeconds = next.freeAtSeconds;
    const endSeconds = startSeconds + task.durationSeconds;
    next.upgrades.push({ ...task, builder: next.builder, startSeconds, endSeconds });
    next.freeAtSeconds = endSeconds;
  }

  return {
    builders: schedule,
    makespanSeconds: Math.max(...schedule.map((b) => b.freeAtSeconds)),
  };
}
