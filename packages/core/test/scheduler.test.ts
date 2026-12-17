import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { scheduleUpgrades, type UpgradeTask } from "../src/scheduler";

const task = (id: string, durationSeconds: number): UpgradeTask => ({ id, durationSeconds });

describe("scheduleUpgrades", () => {
  it("starts the longest upgrades first, each on the earliest free builder", () => {
    const schedule = scheduleUpgrades([task("a", 2), task("b", 5), task("c", 3), task("d", 1)], {
      builders: 2,
    });
    const [first, second] = schedule.builders;
    // b: builder 0 (0-5); c: builder 1 (0-3); a: builder 1 (3-5); d: both free at 5, lowest wins.
    expect(first?.upgrades.map((u) => u.id)).toEqual(["b", "d"]);
    expect(second?.upgrades.map((u) => u.id)).toEqual(["c", "a"]);
    expect(schedule.makespanSeconds).toBe(6);
  });

  it("waits for builders that are already busy", () => {
    const schedule = scheduleUpgrades([task("a", 10)], { builders: 2, busyUntilSeconds: [30] });
    expect(schedule.builders[1]?.upgrades[0]).toMatchObject({ startSeconds: 0, endSeconds: 10 });
    expect(schedule.makespanSeconds).toBe(30);
  });

  it("rejects invalid input", () => {
    expect(() => scheduleUpgrades([], { builders: 0 })).toThrow(RangeError);
    expect(() => scheduleUpgrades([task("a", -1)], { builders: 1 })).toThrow(RangeError);
  });

  it("schedules every task exactly once, without overlap, within Graham's bound", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 1_000_000 }), { maxLength: 40 }),
        fc.integer({ min: 1, max: 8 }),
        (durations, builders) => {
          const tasks = durations.map((d, i) => task(`t${i}`, d));
          const schedule = scheduleUpgrades(tasks, { builders });

          const scheduled = schedule.builders.flatMap((b) => b.upgrades);
          expect(scheduled.map((u) => u.id).sort()).toEqual(tasks.map((t) => t.id).sort());

          for (const builder of schedule.builders) {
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
});
