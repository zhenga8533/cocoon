import type { GameDataBundle, Upgradable } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { arcOf, defenseOf, facingOf, layoutCoverage, modeOf, reaches } from "../src/coverage";
import {
  decodeLayout,
  encodeLayout,
  LAYOUT_SIZE,
  layoutLevel,
  layoutPieces,
  tidyLayout,
} from "../src/layout";

const bundle = realBundle as GameDataBundle;
const items = new Map(bundle.items.map((item) => [item.id, item]));
const home = (key: string): Upgradable => {
  const found = bundle.items.find((item) => item.key === key && item.village === "home");
  if (!found) throw new Error(`no ${key}`);
  return found;
};

describe("defenseOf", () => {
  it("reads a defense's range and targets", () => {
    expect(defenseOf(home("cannon"), 10)?.normal).toMatchObject({
      range: 9,
      ground: true,
      air: false,
    });
    expect(defenseOf(home("air-defense"), 10)?.normal).toMatchObject({ air: true, ground: false });
    expect(defenseOf(home("mortar"), 10)?.normal).toMatchObject({ range: 11, minRange: 4 });
  });

  it("knows the modes a player can switch between", () => {
    const xbow = defenseOf(home("x-bow"), 13);
    expect(xbow?.normal).toMatchObject({ range: 14, air: false });
    expect(xbow?.alternate).toMatchObject({ range: 11.5, air: true, ground: true });
    expect(defenseOf(home("cannon"), 10)?.alternate?.gearUp).toBe(true);
  });

  it("arms the Town Hall from its weapon, by level", () => {
    expect(defenseOf(home("town-hall"), 11)).toBeNull();
    expect(defenseOf(home("town-hall"), 12)?.normal).toMatchObject({
      name: "Giga Tesla",
      range: 10,
    });
    expect(defenseOf(home("town-hall"), 17)?.normal.range).toBe(12);
  });

  it("leaves out what isn't a defense yet, and says why some are left out", () => {
    expect(defenseOf(home("gold-storage"), 10)).toBeNull();
    expect(defenseOf(home("builders-hut"), 13)).toBeNull();
    expect(defenseOf(home("builders-hut"), 14)?.normal.range).toBe(7);
    expect(defenseOf(home("air-sweeper"), 12)?.skipped).toBeUndefined();
    expect(defenseOf(home("spell-tower"), 15)?.skipped).toBe("noTargets");
  });
});

describe("layoutLevel", () => {
  it("puts the Town Hall at the village's level and the rest at their highest", () => {
    expect(layoutLevel(home("town-hall"), 11)).toBe(11);
    expect(layoutLevel(home("cannon"), 1)).toBe(maxCannonAt(1));
  });
});

const maxCannonAt = (townHall: number) =>
  Math.max(
    ...home("cannon")
      .levels.filter((l) => l.hallLevel <= townHall)
      .map((l) => l.level),
  );

describe("one-way defenses", () => {
  it("turn in the game's steps", () => {
    const sweeper = defenseOf(home("air-sweeper"), 12);
    const spitter = defenseOf(home("firespitter"), 17);
    expect(sweeper?.arc).toEqual({ degrees: 105, stepDegrees: 45 });
    expect(spitter?.arc).toEqual({ degrees: 150, stepDegrees: 90 });
    const at = (facing?: number) => ({
      id: 0,
      x: 0,
      y: 0,
      ...(facing === undefined ? {} : { facing }),
    });
    expect(sweeper && facingOf(sweeper, at())).toBe(0);
    expect(sweeper && facingOf(sweeper, at(315))).toBe(315);
    // A Firespitter can't point at 45 degrees; it takes the nearest step.
    expect(spitter && facingOf(spitter, at(135))).toBe(180);
    expect(spitter && facingOf(spitter, at(315))).toBe(0);
    const cannon = defenseOf(home("cannon"), 10);
    expect(cannon && arcOf(cannon, at(90))).toBeUndefined();
  });

  it("reach only inside their arc", () => {
    const mode = { range: 10, air: true, ground: false };
    // A 2 by 2 defense at (10, 10) has its centre at (11, 11). Facing right (90), 90 degrees wide.
    const arc = { degrees: 90, facing: 90 };
    expect(reaches(mode, 10, 10, 2, 16, 11, arc)).toBe(true);
    expect(reaches(mode, 10, 10, 2, 16, 15.9, arc)).toBe(true);
    expect(reaches(mode, 10, 10, 2, 16, 16.1, arc)).toBe(false);
    expect(reaches(mode, 10, 10, 2, 6, 11, arc)).toBe(false);
    expect(reaches(mode, 10, 10, 2, 11, 5, arc)).toBe(false);
    // Facing up-left (315) wraps past 0.
    expect(reaches(mode, 10, 10, 2, 7, 7, { degrees: 90, facing: 315 })).toBe(true);
    expect(reaches(mode, 10, 10, 2, 14, 7, { degrees: 90, facing: 315 })).toBe(false);
  });

  it("cover only the way they face", () => {
    const sweeper = home("air-sweeper");
    const at = (x: number, y: number) => y * LAYOUT_SIZE + x;
    const up = layoutCoverage(
      { townHall: 12, placements: [{ id: sweeper.id, x: 20, y: 20 }] },
      items,
    );
    expect(up.air[at(20, 12)]).toBe(1);
    expect(up.air[at(20, 30)]).toBe(0);
    const down = layoutCoverage(
      { townHall: 12, placements: [{ id: sweeper.id, x: 20, y: 20, facing: 180 }] },
      items,
    );
    expect(down.air[at(20, 12)]).toBe(0);
    expect(down.air[at(20, 30)]).toBe(1);
  });
});

describe("reaches", () => {
  const mortar = { range: 11, minRange: 4, air: false, ground: true };
  it("measures from the defense's centre, between its minimum and maximum range", () => {
    // A 3 by 3 Mortar at (10, 10) has its centre at (11.5, 11.5).
    expect(reaches(mortar, 10, 10, 3, 11.5, 11.5 + 3.9)).toBe(false);
    expect(reaches(mortar, 10, 10, 3, 11.5, 11.5 + 4)).toBe(true);
    expect(reaches(mortar, 10, 10, 3, 11.5 + 11, 11.5)).toBe(true);
    expect(reaches(mortar, 10, 10, 3, 11.5 + 11.1, 11.5)).toBe(false);
  });
});

describe("layoutCoverage", () => {
  const cannon = home("cannon");
  const airDefense = home("air-defense");
  const storage = home("gold-storage");
  const layout = {
    townHall: 10,
    placements: [
      { id: cannon.id, x: 10, y: 10 },
      { id: airDefense.id, x: 30, y: 30 },
      { id: storage.id, x: 14, y: 10 },
      { id: home("wall").id, x: 0, y: 0 },
      { id: home("air-sweeper").id, x: 40, y: 40, facing: 135 },
    ],
  };
  const coverage = layoutCoverage(layout, items);
  const at = (x: number, y: number) => y * LAYOUT_SIZE + x;

  it("counts the defenses reaching each tile, for ground and air", () => {
    expect(coverage.ground[at(11, 11)]).toBe(1);
    expect(coverage.air[at(11, 11)]).toBe(0);
    expect(coverage.air[at(31, 31)]).toBe(1);
    expect(coverage.ground[at(31, 31)]).toBe(0);
    expect(coverage.ground[at(0, 43)]).toBe(0);
  });

  it("gives each building the defenses reaching the ground around it", () => {
    expect(coverage.reach[0]).toEqual({ ground: 1, air: 0 });
    expect(coverage.reach[2]).toEqual({ ground: 1, air: 0 });
    expect(coverage.reach[3]).toBeNull();
    expect(coverage.skipped).toEqual([]);
    expect(
      layoutCoverage(
        { townHall: 15, placements: [{ id: home("spell-tower").id, x: 1, y: 1 }] },
        items,
      ).skipped,
    ).toEqual([{ index: 0, reason: "noTargets" }]);
  });

  it("uses a defense's other mode when it's switched", () => {
    const xbow = home("x-bow");
    const placements = [{ id: xbow.id, x: 20, y: 20, alt: true as const }];
    const defense = defenseOf(xbow, 13);
    expect(defense && modeOf(defense, placements[0] as (typeof placements)[0]).air).toBe(true);
    const switched = layoutCoverage({ townHall: 13, placements }, items);
    expect(switched.air[at(21, 21)]).toBe(1);
  });
});

describe("defense settings in layout codes", () => {
  it("keep facings through a round trip, and drop ones a piece can't take", () => {
    const sweeper = home("air-sweeper");
    const spitter = home("firespitter");
    const layout = {
      townHall: 17,
      placements: [
        { id: sweeper.id, x: 43 - 1, y: 43 - 1, facing: 315 },
        { id: sweeper.id, x: 0, y: 0, facing: 45 },
        { id: spitter.id, x: 10, y: 10, facing: 270 },
        { id: home("cannon").id, x: 20, y: 20, alt: true as const },
      ],
    };
    const decoded = decodeLayout(encodeLayout(layout));
    expect(decoded).toEqual(layout);
    const odd = {
      townHall: 17,
      placements: [
        { id: spitter.id, x: 10, y: 10, facing: 45 },
        { id: home("cannon").id, x: 20, y: 20, facing: 90 },
      ],
    };
    expect(tidyLayout(odd, layoutPieces(bundle, 17)).placements).toEqual([
      { id: spitter.id, x: 10, y: 10 },
      { id: home("cannon").id, x: 20, y: 20 },
    ]);
  });

  it("keep switched modes through a round trip and tidying", () => {
    const xbow = home("x-bow");
    const layout = {
      townHall: 13,
      placements: [
        { id: xbow.id, x: 41, y: 0, alt: true as const },
        { id: xbow.id, x: 10, y: 10 },
      ],
    };
    const decoded = decodeLayout(encodeLayout(layout));
    expect(decoded).toEqual(layout);
    expect(decoded && tidyLayout(decoded, layoutPieces(bundle, 13))).toEqual(layout);
  });
});
