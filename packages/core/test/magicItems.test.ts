import { describe, expect, it } from "vitest";
import { applyMagicItems, type MagicTask } from "../src/magicItems";

const task = (id: string, kind: MagicTask["kind"], hours: number, extra: Partial<MagicTask> = {}) =>
  ({
    id,
    kind,
    pool: kind === "troop" || kind === "spell" ? "lab" : kind === "pet" ? "petHouse" : "builder",
    durationSeconds: hours * 3_600,
    priority: 0,
    cost: [{ resource: "gold", amount: 100 }],
    ...extra,
  }) satisfies MagicTask;

describe("applyMagicItems", () => {
  it("gives each book to the longest upgrade it can finish", () => {
    const tasks = [
      task("cannon", "building", 5),
      task("tesla", "trap", 9),
      task("archer", "troop", 20),
    ];
    const used = applyMagicItems(tasks, { bookOfBuilding: 1 });
    expect(used.map((t) => t.id)).toEqual(["tesla"]);
    expect(tasks[1]).toMatchObject({
      durationSeconds: 0,
      savedSeconds: 9 * 3_600,
      magicItem: "bookOfBuilding",
      cost: [{ resource: "gold", amount: 100 }],
    });
  });

  it("makes hammered upgrades free, but only ones not started", () => {
    const tasks = [
      task("king-underway", "hero", 50, { inProgress: true }),
      task("king", "hero", 40),
      task("cat", "pet", 30),
    ];
    applyMagicItems(tasks, { hammerOfHeroes: 1, bookOfHeroes: 1 });
    expect(tasks.map((t) => [t.id, t.magicItem ?? null])).toEqual([
      ["king-underway", "bookOfHeroes"],
      ["king", "hammerOfHeroes"],
      ["cat", null],
    ]);
    expect(tasks[1]?.cost).toEqual([]);
  });

  it("hands out the Book of Everything last, across every kind", () => {
    const tasks = [
      task("archer", "troop", 20),
      task("rage", "spell", 30),
      task("cannon", "building", 10),
    ];
    applyMagicItems(tasks, { bookOfEverything: 2, bookOfSpells: 1 });
    expect(tasks.map((t) => t.magicItem ?? null)).toEqual([
      "bookOfEverything",
      "bookOfSpells",
      "bookOfEverything",
    ]);
  });

  it("leaves equipment, instant upgrades and spare items alone", () => {
    const tasks = [task("gauntlet", "equipment", 10), task("wall", "building", 0)];
    expect(applyMagicItems(tasks, { bookOfEverything: 5, hammerOfBuilding: 1 })).toEqual([]);
    expect(tasks[0]?.durationSeconds).toBe(10 * 3_600);
  });
});
