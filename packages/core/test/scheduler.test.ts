import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  createClock,
  type Pool,
  type ScheduleOptions,
  scheduleUpgrades,
  type UpgradeTask,
} from "../src/scheduler";

const task = (id: string, durationSeconds: number, extra: Partial<UpgradeTask> = {}) =>
  ({ id, durationSeconds, pool: "builder", priority: durationSeconds, ...extra }) as const;

const workers = (builder: number): ScheduleOptions["workers"] => ({ builder, lab: 1, petHouse: 1 });

const ids = (schedule: ReturnType<typeof scheduleUpgrades>, pool: Pool, worker: number) =>
  schedule.pools[pool].workers[worker]?.upgrades.map((u) => u.id);

describe("createClock", () => {
  it("is the identity without speedups", () => {
    const clock = createClock();
    expect(clock.toWork(123)).toBe(123);
    expect(clock.toCalendar(123)).toBe(123);
  });

  it("runs faster while boosted and maps back", () => {
    // Two potions back to back: 10x for two hours.
    const clock = createClock([
      { startSeconds: 0, durationSeconds: 3_600, factor: 10 },
      { startSeconds: 3_600, durationSeconds: 3_600, factor: 10 },
    ]);
    expect(clock.toWork(3_600)).toBe(36_000);
    expect(clock.toWork(7_200 + 60)).toBe(72_060);
    expect(clock.toCalendar(36_000)).toBe(3_600);
    expect(clock.toCalendar(72_060)).toBe(7_260);
  });
});

describe("scheduleUpgrades", () => {
  it("starts the longest upgrades first, each on the earliest free builder", () => {
    const schedule = scheduleUpgrades([task("a", 2), task("b", 5), task("c", 3), task("d", 1)], {
      workers: workers(2),
    });
    // b: builder 0 (0-5); c: builder 1 (0-3); a: builder 1 (3-5); d: both free at 5, lowest wins.
    expect(ids(schedule, "builder", 0)).toEqual(["b", "d"]);
    expect(ids(schedule, "builder", 1)).toEqual(["c", "a"]);
    expect(schedule.makespanSeconds).toBe(6);
  });

  it("starts upgrades underway now, on their own workers", () => {
    const schedule = scheduleUpgrades([task("a", 10), task("busy", 30, { inProgress: true })], {
      workers: workers(2),
    });
    expect(schedule.pools.builder.workers[0]?.upgrades[0]).toMatchObject({
      id: "busy",
      startSeconds: 0,
      endSeconds: 30,
    });
    expect(schedule.pools.builder.workers[1]?.upgrades[0]).toMatchObject({
      id: "a",
      endSeconds: 10,
    });
    expect(schedule.makespanSeconds).toBe(30);
  });

  it("waits for the tasks a task comes after, across pools", () => {
    const schedule = scheduleUpgrades(
      [task("hall", 100), task("research", 10, { pool: "lab", after: ["hall"] })],
      { workers: workers(1) },
    );
    expect(schedule.pools.lab.workers[0]?.upgrades[0]).toMatchObject({
      startSeconds: 100,
      endSeconds: 110,
    });
  });

  it("breaks ties by priority, not duration", () => {
    const schedule = scheduleUpgrades([task("long", 50), task("urgent", 5, { priority: 99 })], {
      workers: workers(1),
    });
    expect(ids(schedule, "builder", 0)).toEqual(["urgent", "long"]);
  });

  it("waits until the budget covers each upgrade, sharing one wallet", () => {
    const gold = (amount: number) => [{ resource: "gold" as const, amount }];
    const schedule = scheduleUpgrades(
      [
        task("a", 10, { cost: gold(100) }),
        task("b", 10, { cost: gold(100), pool: "lab" }),
        task("free", 10, { cost: [{ resource: "gems", amount: 5 }] }),
      ],
      { workers: workers(2), budget: { gold: { stored: 100, perSecond: 1 } } },
    );
    const all = Object.values(schedule.pools).flatMap((p) => p.workers.flatMap((w) => w.upgrades));
    const start = (id: string) => all.find((u) => u.id === id)?.startSeconds;
    expect(start("a")).toBe(0);
    expect(start("b")).toBe(100); // the second 100 gold takes 100 seconds to earn
    expect(start("free")).toBe(0); // gems aren't budgeted
  });

  it("saves only what the storages hold, and waits for bigger ones", () => {
    const gold = (amount: number) => [{ resource: "gold" as const, amount }];
    const schedule = scheduleUpgrades(
      [
        // Costs more than the 500 the storages hold until the storage upgrade (ends at 100) adds 500.
        task("expensive", 10, { cost: gold(800), priority: 100 }),
        task("storage", 100, { capacity: gold(500), priority: 1 }),
      ],
      { workers: workers(2), budget: { gold: { stored: 0, perSecond: 10, capacity: 500 } } },
    );
    const all = schedule.pools.builder.workers.flatMap((w) => w.upgrades);
    // Full at t=50, stuck at 500 until t=100, then 300 more at 10/s.
    expect(all.find((u) => u.id === "expensive")?.startSeconds).toBe(130);
    expect(schedule.unscheduled).toEqual([]);
  });

  it("leaves out what the storages can never hold", () => {
    const schedule = scheduleUpgrades(
      [task("a", 10, { cost: [{ resource: "gold", amount: 800 }] })],
      { workers: workers(1), budget: { gold: { stored: 0, perSecond: 10, capacity: 500 } } },
    );
    expect(schedule.unscheduled.map((t) => t.id)).toEqual(["a"]);
  });

  it("counts storage upgrades already underway", () => {
    const schedule = scheduleUpgrades(
      [
        task("storage", 100, { capacity: [{ resource: "gold", amount: 500 }], inProgress: true }),
        task("a", 10, { cost: [{ resource: "gold", amount: 800 }] }),
      ],
      { workers: workers(2), budget: { gold: { stored: 0, perSecond: 10, capacity: 500 } } },
    );
    const all = schedule.pools.builder.workers.flatMap((w) => w.upgrades);
    expect(all.find((u) => u.id === "a")?.startSeconds).toBe(130);
  });

  it("leaves out what can never be afforded, and what comes after it", () => {
    const schedule = scheduleUpgrades(
      [
        task("a", 10, { cost: [{ resource: "elixir", amount: 1 }] }),
        task("b", 10, { after: ["a"] }),
        task("c", 10),
      ],
      { workers: workers(1), budget: { elixir: { stored: 0, perSecond: 0 } } },
    );
    expect(schedule.unscheduled.map((t) => t.id)).toEqual(["a", "b"]);
    expect(ids(schedule, "builder", 0)).toEqual(["c"]);
  });

  it("speeds work up while boosted", () => {
    const schedule = scheduleUpgrades([task("a", 36_000 + 100)], {
      workers: workers(1),
      speedups: { builder: [{ startSeconds: 0, durationSeconds: 3_600, factor: 10 }] },
    });
    expect(schedule.makespanSeconds).toBe(3_700);
  });

  it("speeds up only the worker a speedup names", () => {
    // Two builders on equal upgrades; a helper doubles the first one's speed for an hour.
    const schedule = scheduleUpgrades([task("a", 7_200), task("b", 7_200)], {
      workers: workers(2),
      speedups: { builder: [{ startSeconds: 0, durationSeconds: 3_600, factor: 2, worker: 0 }] },
    });
    const ends = schedule.pools.builder.workers.map((w) => w.upgrades[0]?.endSeconds);
    expect(ends).toEqual([3_600, 7_200]);
  });

  it("follows many short speedups", () => {
    // An hour at 9x every day: 8 extra hours a day.
    const daily = Array.from({ length: 400 }, (_, day) => ({
      startSeconds: day * 86_400,
      durationSeconds: 3_600,
      factor: 9,
    }));
    const clock = createClock(daily);
    expect(clock.toWork(86_400 * 10)).toBe(86_400 * 10 + 8 * 3_600 * 10);
    expect(clock.toCalendar(clock.toWork(123_456_7))).toBeCloseTo(123_456_7);
  });

  it("rejects invalid input", () => {
    expect(() => scheduleUpgrades([], { workers: workers(0) })).toThrow(RangeError);
    expect(() => scheduleUpgrades([task("a", -1)], { workers: workers(1) })).toThrow(RangeError);
    expect(() =>
      scheduleUpgrades([task("a", 1, { after: ["x"] })], { workers: workers(1) }),
    ).toThrow(RangeError);
  });

  it("schedules every task exactly once, without overlap, within Graham's bound", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 1_000_000 }), { maxLength: 40 }),
        fc.integer({ min: 1, max: 8 }),
        (durations, builders) => {
          const tasks = durations.map((d, i) => task(`t${i}`, d));
          const schedule = scheduleUpgrades(tasks, { workers: workers(builders) });

          const scheduled = schedule.pools.builder.workers.flatMap((b) => b.upgrades);
          expect(scheduled.map((u) => u.id).sort()).toEqual(tasks.map((t) => t.id).sort());

          for (const builder of schedule.pools.builder.workers) {
            let cursor = 0;
            for (const upgrade of builder.upgrades) {
              expect(upgrade.startSeconds).toBeGreaterThanOrEqual(cursor);
              cursor = upgrade.endSeconds;
            }
          }

          // Graham's list-scheduling bound holds for any greedy assignment:
          // makespan <= total / m + (1 - 1/m) * longest.
          const total = durations.reduce((a, b) => a + b, 0);
          const longest = Math.max(0, ...durations);
          expect(schedule.makespanSeconds).toBeLessThanOrEqual(
            total / builders + (1 - 1 / builders) * longest + 1e-6,
          );
        },
      ),
    );
  });

  it("respects dependencies and the budget on random chains", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ d: fc.integer({ min: 0, max: 1_000 }), g: fc.nat(500) }), {
          minLength: 1,
          maxLength: 30,
        }),
        fc.integer({ min: 1, max: 4 }),
        (specs, builders) => {
          // Three interleaved chains: task i comes after task i - 3.
          const tasks = specs.map(({ d, g }, i) =>
            task(`t${i}`, d, {
              after: i >= 3 ? [`t${i - 3}`] : [],
              cost: [{ resource: "gold", amount: g }],
            }),
          );
          const budget = { gold: { stored: 200, perSecond: 2 } };
          const schedule = scheduleUpgrades(tasks, { workers: workers(builders), budget });
          const upgrades = schedule.pools.builder.workers.flatMap((w) => w.upgrades);
          expect(upgrades).toHaveLength(tasks.length);

          const end = new Map(upgrades.map((u) => [u.id, u.endSeconds]));
          let spent = 0;
          for (const u of upgrades.toSorted((a, b) => a.startSeconds - b.startSeconds)) {
            for (const id of u.after ?? []) {
              expect(u.startSeconds).toBeGreaterThanOrEqual(end.get(id) ?? Infinity);
            }
            spent += u.cost?.[0]?.amount ?? 0;
            expect(spent).toBeLessThanOrEqual(200 + 2 * u.startSeconds + 1e-6);
          }
        },
      ),
    );
  });
});
