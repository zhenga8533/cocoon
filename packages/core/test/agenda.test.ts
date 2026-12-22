import type { GameDataBundle } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { agendaOf, nextUp } from "../src/agenda";
import { planVillage } from "../src/planner";
import { createSampleVillage } from "../src/sampleVillage";
import { upgradesUnderway } from "../src/tracker";
import { VillageExport } from "../src/villageExport";
import { buildersOf } from "../src/villages";

const bundle = realBundle as GameDataBundle;
const id = (key: string) => {
  const found = bundle.items.find((i) => i.key === key && i.village === "home");
  if (!found) throw new Error(`no ${key}`);
  return found.id;
};
const sample = createSampleVillage(bundle, 14);

describe("nextUp", () => {
  it("gives each free builder an upgrade the plan starts now", () => {
    const plan = planVillage(bundle, sample, {});
    const builders = nextUp(plan).find((n) => n.pool === "builder");
    const busy = upgradesUnderway(bundle, sample).filter((u) => u.pool === "builder");
    const count = busy.reduce((sum, u) => sum + u.count, 0);
    expect(builders).toMatchObject({ workers: plan.builders, free: plan.builders - count });
    expect(builders?.now.reduce((sum, n) => sum + n.count, 0)).toBe(builders?.free);
    expect(builders?.now.every((n) => !n.task.inProgress && n.task.startSeconds <= 60)).toBe(true);
    expect(builders?.freeInSeconds).toBeGreaterThan(0);
  });

  it("puts copies of one upgrade together", () => {
    const village = VillageExport.parse({
      buildings: [
        { data: id("town-hall"), lvl: 3 },
        { data: id("cannon"), lvl: 1, cnt: 2 },
      ],
    });
    const plan = planVillage(bundle, village, { builders: 30 });
    const cannons = nextUp(plan)[0]?.now.filter(
      (n) => n.task.key === "cannon" && n.task.level === 2,
    );
    expect(cannons).toMatchObject([{ count: 2 }]);
  });

  it("says what waits when nothing is affordable yet", () => {
    const village = VillageExport.parse({
      buildings: [
        { data: id("town-hall"), lvl: 5 },
        { data: id("gold-storage"), lvl: 9, cnt: 2 },
      ],
    });
    const plan = planVillage(bundle, village, {
      budget: { gold: { stored: 0, perDay: 100 }, elixir: { stored: 0, perDay: 100 } },
    });
    const [builders] = nextUp(plan);
    expect(builders?.free).toBe(plan.builders);
    expect(builders?.later?.startSeconds).toBeGreaterThan(60);
  });
});

describe("agendaOf", () => {
  it("lists every village's free workers and finishes, soonest first", () => {
    const { free, finishing } = agendaOf(bundle, [
      { id: "#A", village: sample },
      { id: "#B", village: sample, builders: { home: 3 } },
    ]);
    const freeBuilders = (village: string) =>
      free.find((f) => f.id === village && f.which === "home" && f.pool === "builder")?.count ?? 0;
    expect(freeBuilders("#A") - freeBuilders("#B")).toBe(buildersOf(bundle, sample) - 3);
    expect(new Set(finishing.map((f) => f.id))).toEqual(new Set(["#A", "#B"]));
    const times = finishing.map((f) => f.secondsLeft);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
  });

  it("leaves out workers with nothing to start", () => {
    // No Laboratory, so nothing to research; no Pet House; no Builder Base.
    const village = VillageExport.parse({
      buildings: [
        { data: id("town-hall"), lvl: 1 },
        { data: id("builders-hut"), lvl: 1, cnt: 2 },
      ],
    });
    const { free, finishing } = agendaOf(bundle, [{ id: "#A", village }]);
    expect(free.map((f) => f.pool)).toEqual(["builder"]);
    expect(finishing).toEqual([]);
  });
});
