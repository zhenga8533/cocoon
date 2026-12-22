import type { GameDataBundle, Upgradable, Village } from "@cocoon/game-data";
import type { Plan, PlannedTask } from "./planner";
import { POOLS, type Pool, type ScheduledUpgrade } from "./scheduler";
import { availableUpgrades, upgradesUnderway } from "./tracker";
import type { VillageExport } from "./villageExport";
import { buildersOf, hallLevelOf } from "./villages";

/** Upgrades a plan starts within this long count as starting now. */
const NOW_SECONDS = 60;

/** What one kind of worker should do next, by the plan. */
export interface NextUp {
  pool: Pool;
  workers: number;
  /** Workers without an upgrade underway. */
  free: number;
  /** What the plan has the free workers start now, and place at once; the same upgrade on several copies is one. */
  now: { task: ScheduledUpgrade<PlannedTask>; count: number }[];
  /** The first upgrade it starts later: when a worker frees up, or once it's affordable. */
  later: ScheduledUpgrade<PlannedTask> | null;
  /** Seconds until the next worker finishes, or null when none is busy. */
  freeInSeconds: number | null;
}

/** What to do now, for each kind of worker the plan has work for. */
export function nextUp(plan: Plan): NextUp[] {
  return POOLS.flatMap((pool) => {
    const all = plan.schedule.pools[pool].workers.map((w) => w.upgrades);
    const queues = all.map((queue) => queue.filter((t) => t.durationSeconds > 0));
    // Building something new can take no time, such as placing a trap: it's done on the way.
    const placed = all
      .flat()
      .filter((t) => t.durationSeconds === 0 && t.level === 1 && t.startSeconds <= NOW_SECONDS);
    if (placed.length === 0 && queues.every((queue) => queue.length === 0)) return [];
    const workers = pool === "builder" ? plan.builders : 1;
    const underway = queues.flatMap((queue) => queue.filter((t) => t.inProgress));
    const now = new Map<string, NextUp["now"][number]>();
    // A worker's first job can only follow what's placed just before it, on the same copy.
    const unplaced = new Set(placed.map((t) => t.copy));
    const firsts = queues.flatMap(([first]) =>
      first && !first.inProgress && first.startSeconds <= NOW_SECONDS && !unplaced.has(first.copy)
        ? [first]
        : [],
    );
    for (const first of [...placed, ...firsts]) {
      const step = `${first.key}:${first.level}:${first.supercharge ?? 0}`;
      const same = now.get(step);
      if (same) same.count += 1;
      else now.set(step, { task: first, count: 1 });
    }
    const later = queues
      .flat()
      .filter((t) => !t.inProgress && t.startSeconds > NOW_SECONDS)
      .toSorted((a, b) => a.startSeconds - b.startSeconds);
    return [
      {
        pool,
        workers,
        free: Math.max(0, workers - underway.length),
        now: [...now.values()],
        later: later[0] ?? null,
        freeInSeconds: underway.length ? Math.min(...underway.map((t) => t.endSeconds)) : null,
      },
    ];
  });
}

/** A village to look over, brought up to the present. */
export interface AgendaVillage {
  id: string;
  village: VillageExport;
  /** Its home builders and Builder Base builders, when not the village's own count. */
  builders?: Partial<Record<Village, number | undefined>>;
}

export interface Agenda {
  /** Workers with nothing to do though there's an upgrade they could start. */
  free: { id: string; which: Village; pool: Pool; count: number }[];
  /** Upgrades underway, soonest done first. */
  finishing: {
    id: string;
    which: Village;
    pool: Pool;
    item: Upgradable;
    /** The level the copies are at now. */
    fromLevel: number;
    supercharge?: number;
    count: number;
    secondsLeft: number;
  }[];
}

/** Every village's free workers and coming finishes in one list. */
export function agendaOf(bundle: GameDataBundle, villages: readonly AgendaVillage[]): Agenda {
  const free: Agenda["free"] = [];
  const finishing: Agenda["finishing"] = [];
  for (const { id, village, builders } of villages) {
    for (const which of ["home", "builderBase"] as const) {
      if (hallLevelOf(bundle, village, which) < 1) continue;
      const underway = upgradesUnderway(bundle, village, which);
      const startable = availableUpgrades(bundle, village, which).filter(
        (u) => u.next.durationSeconds > 0,
      );
      for (const pool of POOLS) {
        const workers =
          pool === "builder" ? (builders?.[which] ?? buildersOf(bundle, village, which)) : 1;
        const busy = underway.filter((u) => u.pool === pool).reduce((sum, u) => sum + u.count, 0);
        // No more free workers than there are upgrades for them.
        const work = startable.filter((u) => u.pool === pool).reduce((sum, u) => sum + u.count, 0);
        const count = Math.min(workers - busy, work);
        if (count > 0) free.push({ id, which, pool, count });
      }
      finishing.push(...underway.map((u) => ({ id, which, ...u })));
    }
  }
  return { free, finishing: finishing.sort((a, b) => a.secondsLeft - b.secondsLeft) };
}
