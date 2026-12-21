import type { Resource } from "@cocoon/game-data";
import { Account } from "./account";

/** A worker pool: builders, the Laboratory or the Pet House. */
export type Pool = "builder" | "lab" | "petHouse";

export const POOLS: readonly Pool[] = ["builder", "lab", "petHouse"];

export interface UpgradeTask {
  id: string;
  pool: Pool;
  /** Work time; boosts make it pass faster than calendar time. */
  durationSeconds: number;
  /** Higher goes first when several tasks could start at the same moment. */
  priority: number;
  /** Tasks that must finish before this one starts. */
  after?: readonly string[];
  /** Paid when the task starts. */
  cost?: readonly { resource: Resource; amount: number }[];
  /** Storage capacity the task adds when it finishes, such as a bigger Gold Storage. */
  capacity?: readonly { resource: Resource; amount: number }[];
  /** Already underway: starts now on its own worker, needs no payment and ignores `after`. */
  inProgress?: boolean;
}

export type ScheduledUpgrade<T extends UpgradeTask = UpgradeTask> = T & {
  worker: number;
  startSeconds: number;
  endSeconds: number;
};

export interface WorkerSchedule<T extends UpgradeTask = UpgradeTask> {
  worker: number;
  upgrades: ScheduledUpgrade<T>[];
  freeAtSeconds: number;
}

export interface PoolSchedule<T extends UpgradeTask = UpgradeTask> {
  workers: WorkerSchedule<T>[];
  /** When the pool's last worker finishes, in seconds from now. */
  makespanSeconds: number;
}

export interface Schedule<T extends UpgradeTask = UpgradeTask> {
  pools: Record<Pool, PoolSchedule<T>>;
  /** Tasks that could never start: unaffordable at the given income, or after one that is. */
  unscheduled: T[];
  /** When the last task finishes, in seconds from now. */
  makespanSeconds: number;
}

/**
 * A stretch of calendar time in which a pool works `factor` times as fast: every worker (a potion),
 * or only `worker` (a helper).
 */
export interface Speedup {
  startSeconds: number;
  durationSeconds: number;
  factor: number;
  /** The pool's worker it speeds up, by index; every worker when left out. */
  worker?: number;
}

export interface ScheduleOptions {
  workers: Record<Pool, number>;
  speedups?: Partial<Record<Pool, readonly Speedup[]>>;
  /**
   * Resources to budget, each with what is in storage now, what comes in per second and, when
   * given, how much the storages hold now. Costs in other resources are ignored. Without a
   * budget, everything is affordable.
   */
  budget?: Partial<Record<Resource, { stored: number; perSecond: number; capacity?: number }>>;
}

/** Maps between calendar time and a pool's work time, which runs faster while boosted. */
export interface Clock {
  toWork(calendarSeconds: number): number;
  toCalendar(workSeconds: number): number;
}

export function createClock(speedups: readonly Speedup[] = []): Clock {
  const sorted = speedups
    .filter((s) => s.durationSeconds > 0 && s.factor > 0)
    .toSorted((a, b) => a.startSeconds - b.startSeconds);
  // Breakpoints where the speed changes: [calendar, work, speed after this point].
  const points: [number, number, number][] = [[0, 0, 1]];
  let calendar = 0;
  let work = 0;
  for (const { startSeconds, durationSeconds, factor } of sorted) {
    const start = Math.max(startSeconds, calendar);
    const end = startSeconds + durationSeconds;
    if (end <= start) continue;
    work += start - calendar;
    points.push([start, work, factor]);
    work += (end - start) * factor;
    calendar = end;
    points.push([end, work, 1]);
  }

  // The last breakpoint at or before `value`; both axes only grow, so binary search works.
  const find = (value: number, axis: 0 | 1) => {
    let low = 0;
    let high = points.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if ((points[mid] as [number, number, number])[axis] <= value) low = mid;
      else high = mid - 1;
    }
    return points[low] as [number, number, number];
  };
  return {
    toWork(t) {
      const [c, w, speed] = find(t, 0);
      return w + (t - c) * speed;
    },
    toCalendar(w) {
      const [c, pw, speed] = find(w, 1);
      return c + (w - pw) / speed;
    },
  };
}

/**
 * List scheduling across the builder, lab and pet house pools at once, because they share one
 * wallet and some tasks wait on others (a Town Hall upgrade gates everything it unlocks).
 *
 * Every step commits the task that can start soonest: its worker is free, the tasks it comes
 * after are done, and the budget covers it. Ties go to the higher priority, so with no budget
 * and no dependencies, priority = duration gives the Longest Processing Time rule, which is
 * within 4/3 of the best possible finish. Steps commit in time order, so each resource's
 * savings (`Account`) can be followed forward: income up to the storages' capacity, which grows
 * as storage upgrades finish, minus what upgrades cost when they start.
 */
export function scheduleUpgrades<T extends UpgradeTask>(
  tasks: readonly T[],
  { workers, speedups = {}, budget = {} }: ScheduleOptions,
): Schedule<T> {
  for (const pool of POOLS) {
    if (!Number.isInteger(workers[pool]) || workers[pool] < 1) {
      throw new RangeError(`${pool} workers must be a positive integer, got ${workers[pool]}`);
    }
  }
  const byId = new Map<string, T>();
  for (const task of tasks) {
    if (!Number.isFinite(task.durationSeconds) || task.durationSeconds < 0) {
      throw new RangeError(`task ${task.id} has an invalid duration ${task.durationSeconds}`);
    }
    if (byId.has(task.id)) throw new RangeError(`duplicate task id ${task.id}`);
    byId.set(task.id, task);
  }
  for (const task of tasks) {
    for (const id of task.after ?? []) {
      if (!byId.has(id)) throw new RangeError(`task ${task.id} comes after unknown task ${id}`);
    }
  }

  // One clock per worker: the pool's speedups, and those for that worker alone.
  const clocks = Object.fromEntries(
    POOLS.map((pool) => [
      pool,
      Array.from({ length: workers[pool] }, (_, worker) =>
        createClock(
          (speedups[pool] ?? []).filter((s) => s.worker === undefined || s.worker === worker),
        ),
      ),
    ]),
  ) as Record<Pool, Clock[]>;
  const finish = (pool: Pool, worker: number, start: number, duration: number) => {
    const clock = clocks[pool][worker] as Clock;
    return clock.toCalendar(clock.toWork(start) + duration);
  };

  const pools = Object.fromEntries(
    POOLS.map((pool) => [
      pool,
      {
        workers: Array.from({ length: workers[pool] }, (_, worker) => ({
          worker,
          upgrades: [] as ScheduledUpgrade<T>[],
          freeAtSeconds: 0,
        })),
        makespanSeconds: 0,
      },
    ]),
  ) as Record<Pool, PoolSchedule<T>>;

  const endOf = new Map<string, number>();
  const commit = (task: T, worker: WorkerSchedule<T>, start: number) => {
    const end = finish(task.pool, worker.worker, start, task.durationSeconds);
    worker.upgrades.push({ ...task, worker: worker.worker, startSeconds: start, endSeconds: end });
    worker.freeAtSeconds = end;
    endOf.set(task.id, end);
  };
  const earliestWorker = (pool: Pool) =>
    pools[pool].workers.reduce((a, b) => (b.freeAtSeconds < a.freeAtSeconds ? b : a));

  // Upgrades underway hold their workers from now, longest on the first free worker.
  const pending: T[] = [];
  for (const task of [...tasks].sort(
    (a, b) => b.durationSeconds - a.durationSeconds || a.id.localeCompare(b.id),
  )) {
    if (!task.inProgress) pending.push(task);
    else {
      const worker = earliestWorker(task.pool);
      commit(task, worker, worker.freeAtSeconds);
    }
  }

  const accounts = new Map<Resource, Account>();
  for (const [resource, { stored, perSecond, capacity }] of Object.entries(budget) as [
    Resource,
    { stored: number; perSecond: number; capacity?: number },
  ][]) {
    accounts.set(resource, new Account(stored, perSecond, capacity));
  }
  // Storage upgrades already underway add their capacity when they finish.
  for (const task of tasks) {
    if (!task.inProgress) continue;
    for (const { resource, amount } of task.capacity ?? []) {
      accounts.get(resource)?.addCapacity(endOf.get(task.id) ?? 0, amount);
    }
  }
  const affordableAt = (task: T): number => {
    let at = 0;
    for (const { resource, amount } of task.cost ?? []) {
      const account = accounts.get(resource);
      if (account && amount > 0) at = Math.max(at, account.affordableAt(amount));
    }
    return at;
  };

  // Tasks whose predecessors are all scheduled, by priority then id for stable output.
  const waitingOn = new Map<string, number>();
  const followers = new Map<string, T[]>();
  const ready: T[] = [];
  for (const task of pending) {
    const open = (task.after ?? []).filter((id) => !endOf.has(id));
    waitingOn.set(task.id, open.length);
    for (const id of open) followers.set(id, [...(followers.get(id) ?? []), task]);
    if (open.length === 0) ready.push(task);
  }
  const order = (a: T, b: T) => b.priority - a.priority || a.id.localeCompare(b.id);
  ready.sort(order);

  while (ready.length > 0) {
    let best: { index: number; start: number; worker: WorkerSchedule<T> } | undefined;
    const free = Object.fromEntries(POOLS.map((p) => [p, earliestWorker(p)])) as Record<
      Pool,
      WorkerSchedule<T>
    >;
    for (const [index, task] of ready.entries()) {
      const worker = free[task.pool];
      let start = worker.freeAtSeconds;
      for (const id of task.after ?? []) start = Math.max(start, endOf.get(id) ?? 0);
      if (best && start >= best.start) continue;
      start = Math.max(start, affordableAt(task));
      if (!best || start < best.start) best = { index, start, worker };
    }
    if (!best || !Number.isFinite(best.start)) break;

    const [task] = ready.splice(best.index, 1) as [T];
    for (const { resource, amount } of task.cost ?? []) {
      accounts.get(resource)?.spend(best.start, amount);
    }
    commit(task, best.worker, best.start);
    const end = endOf.get(task.id) ?? best.start;
    for (const { resource, amount } of task.capacity ?? []) {
      accounts.get(resource)?.addCapacity(end, amount);
    }
    for (const next of followers.get(task.id) ?? []) {
      const left = (waitingOn.get(next.id) ?? 1) - 1;
      waitingOn.set(next.id, left);
      if (left === 0) {
        const at = ready.findIndex((other) => order(next, other) < 0);
        ready.splice(at < 0 ? ready.length : at, 0, next);
      }
    }
  }

  for (const pool of POOLS) {
    pools[pool].makespanSeconds = Math.max(0, ...pools[pool].workers.map((w) => w.freeAtSeconds));
  }
  return {
    pools,
    unscheduled: pending.filter((task) => !endOf.has(task.id)),
    makespanSeconds: Math.max(...POOLS.map((pool) => pools[pool].makespanSeconds)),
  };
}
