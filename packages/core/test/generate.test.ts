import type { GameDataBundle } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { layoutCoverage } from "../src/coverage";
import { generateLayout, layoutRole } from "../src/generate";
import { layoutPieces, placedCounts, stageOf, tidyLayout } from "../src/layout";

const bundle = realBundle as GameDataBundle;
const items = new Map(bundle.items.map((item) => [item.id, item]));
const home = (key: string) => {
  const found = bundle.items.find((item) => item.key === key && item.village === "home");
  if (!found) throw new Error(`no ${key}`);
  return found;
};
const hallLevels = home("town-hall").levels.length;

describe("layoutRole", () => {
  it("reads each building's role from the game data", () => {
    expect(layoutRole(home("town-hall"), 13)).toBe("townHall");
    expect(layoutRole(home("cannon"), 13)).toBe("defense");
    expect(layoutRole(home("air-sweeper"), 13)).toBe("defense");
    expect(layoutRole(home("gold-storage"), 13)).toBe("storage");
    expect(layoutRole(home("dark-elixir-storage"), 13)).toBe("storage");
    expect(layoutRole(home("clan-castle"), 13)).toBe("clanCastle");
    expect(layoutRole(home("army-camp"), 13)).toBe("support");
    expect(layoutRole(home("blacksmith"), 13)).toBe("support");
    expect(layoutRole(home("builders-hut"), 13)).toBe("support");
    expect(layoutRole(home("builders-hut"), 14)).toBe("defense");
    expect(layoutRole(home("wall"), 13)).toBe("wall");
    expect(layoutRole(home("giant-bomb"), 13)).toBe("trap");
  });
});

describe("generateLayout", () => {
  it("makes a valid base at every Town Hall level", () => {
    for (let townHall = 1; townHall <= hallLevels; townHall++) {
      const layout = generateLayout(bundle, townHall, { rounds: 40 });
      // Nothing overlaps, leaves the map or goes over the Town Hall's counts.
      expect(tidyLayout(bundle, layout), `Town Hall ${townHall}`).toEqual(layout);
      expect(layout.placements.some((p) => p.id === home("town-hall").id)).toBe(true);
    }
  });

  it("places every building and trap at Town Hall 13, and walls up to its count", () => {
    const layout = generateLayout(bundle, 13);
    const counts = placedCounts(layout.placements);
    for (const piece of layoutPieces(bundle, 13)) {
      if (piece.item.key === "wall") {
        expect(counts.get(piece.item.id)).toBeGreaterThan(piece.allowed * 0.6);
        expect(counts.get(piece.item.id)).toBeLessThanOrEqual(piece.allowed);
      } else {
        expect(counts.get(piece.item.id), piece.item.key).toBe(piece.allowed);
      }
    }
  });

  it("puts the Town Hall in the middle and its defenses in reach of every building", () => {
    for (const townHall of [6, 10, 13, 17]) {
      const layout = generateLayout(bundle, townHall);
      const hall = layout.placements.find((p) => p.id === home("town-hall").id);
      expect(hall && Math.abs(hall.x + 2 - 22)).toBeLessThanOrEqual(4);
      expect(hall && Math.abs(hall.y + 2 - 22)).toBeLessThanOrEqual(4);
      const { reach } = layoutCoverage(layout, items);
      const least = Math.min(...reach.flatMap((r) => (r ? [r.ground] : [])));
      expect(least, `Town Hall ${townHall}`).toBeGreaterThan(0);
    }
  });

  it("gives the same base for a seed and another for a new one", () => {
    const a = generateLayout(bundle, 12, { seed: 7 });
    expect(generateLayout(bundle, 12, { seed: 7 })).toEqual(a);
    expect(generateLayout(bundle, 12, { seed: 8 })).not.toEqual(a);
  });

  it("points one-way defenses away from the middle", () => {
    const layout = generateLayout(bundle, 13);
    for (const p of layout.placements.filter((p) => p.id === home("air-sweeper").id)) {
      const bearing = (Math.atan2(p.x + 1 - 22, -(p.y + 1 - 22)) * 180) / Math.PI;
      const off = Math.abs(((((bearing - (p.facing ?? 0)) % 360) + 540) % 360) - 180);
      expect(off).toBeLessThanOrEqual(22.5);
    }
  });

  it("is quick enough to run on a phone", () => {
    const started = Date.now();
    generateLayout(bundle, hallLevels);
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it("makes a valid Builder Base at every Builder Hall level, a base in each stage", () => {
    const halls = bundle.items.find((i) => i.key === "builder-hall-bb");
    const outpost = bundle.items.find((i) => i.key === "ottos-outpost-bb");
    for (let hall = 1; hall <= (halls?.levels.length ?? 0); hall++) {
      const layout = generateLayout(bundle, hall, { rounds: 40, village: "builderBase" });
      expect(layout.village).toBe("builderBase");
      expect(tidyLayout(bundle, layout), `Builder Hall ${hall}`).toEqual(layout);
      const hallAt = layout.placements.find((p) => p.id === halls?.id);
      expect(hallAt && stageOf(hallAt)).toBe(1);
      const outpostAt = layout.placements.find((p) => p.id === outpost?.id);
      expect(outpostAt && stageOf(outpostAt)).toBe(hall >= 6 ? 2 : undefined);
    }
  });

  it("shares every Builder Base defense and trap out between the stages", () => {
    const layout = generateLayout(bundle, 10, { village: "builderBase" });
    const counts = placedCounts(layout.placements);
    const stage2 = placedCounts(layout.placements.filter((p) => stageOf(p) === 2));
    for (const piece of layoutPieces(bundle, 10, "builderBase")) {
      if (piece.item.key === "wall-bb") continue;
      expect(counts.get(piece.item.id), piece.item.key).toBe(piece.allowed);
    }
    const defenses = new Set(bundle.builderBaseStages?.defenses);
    const inStage2 = [...stage2].filter(([id]) => defenses.has(id));
    expect(inStage2.reduce((sum, [, n]) => sum + n, 0)).toBeGreaterThan(8);
  });
});
