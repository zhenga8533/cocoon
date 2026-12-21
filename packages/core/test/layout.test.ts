import type { GameDataBundle } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import {
  decodeLayout,
  encodeLayout,
  fits,
  LAYOUT_SIZE,
  type Layout,
  layoutPieces,
  layoutStages,
  occupancy,
  placedCounts,
  stagePieces,
  stageRules,
  tidyLayout,
} from "../src/layout";
import { fromLegacyId } from "../src/legacyIds";

const bundle = realBundle as GameDataBundle;
const pieces = layoutPieces(bundle, 17);
const piece = (key: string) => {
  const found = pieces.find((p) => p.item.key === key);
  if (!found) throw new Error(`no ${key}`);
  return found;
};
const townHall = piece("town-hall").item.id;
const wall = piece("wall").item.id;
const cannon = piece("cannon").item.id;
const sizeOf = (id: number) => pieces.find((p) => p.item.id === id)?.size ?? 1;

describe("layoutPieces", () => {
  it("lists what a Town Hall can place, with footprints and counts", () => {
    expect(piece("town-hall")).toMatchObject({ size: 4, allowed: 1 });
    expect(piece("wall")).toMatchObject({ size: 1, allowed: 325 });
    expect(piece("cannon")).toMatchObject({ size: 3, allowed: 7 });
    expect(piece("giant-bomb")).toMatchObject({ size: 2 });
    expect(pieces.every((p) => p.allowed > 0 && p.item.village === "home")).toBe(true);
  });

  it("has less at a low Town Hall", () => {
    const first = layoutPieces(bundle, 1).map((p) => p.item.key);
    expect(first).toContain("town-hall");
    expect(first).not.toContain("x-bow");
  });
});

describe("occupancy and fits", () => {
  const placements = [
    { id: townHall, x: 20, y: 20 },
    { id: wall, x: 0, y: 0 },
  ];
  const grid = occupancy(placements, sizeOf);

  it("marks every tile of each footprint", () => {
    expect(grid[20 * LAYOUT_SIZE + 20]).toBe(0);
    expect(grid[23 * LAYOUT_SIZE + 23]).toBe(0);
    expect(grid[24 * LAYOUT_SIZE + 23]).toBe(-1);
    expect(grid[0]).toBe(1);
  });

  it("refuses overlaps and the map's edge, but not the piece being moved", () => {
    expect(fits(grid, 3, 17, 17)).toBe(true);
    expect(fits(grid, 3, 18, 18)).toBe(false);
    expect(fits(grid, 3, 18, 18, 0)).toBe(true);
    expect(fits(grid, 3, 41, 0)).toBe(true);
    expect(fits(grid, 3, 42, 0)).toBe(false);
    expect(fits(grid, 1, -1, 5)).toBe(false);
  });
});

describe("tidyLayout", () => {
  it("drops unknown pieces, overlaps, strays and extras", () => {
    const layout: Layout = {
      townHall: 17,
      placements: [
        { id: townHall, x: 20, y: 20 },
        { id: townHall, x: 0, y: 0 }, // a second Town Hall
        { id: cannon, x: 21, y: 21 }, // on the Town Hall
        { id: cannon, x: 42, y: 0 }, // off the edge
        { id: 999, x: 5, y: 5 }, // unknown
        { id: cannon, x: 10, y: 10 },
      ],
    };
    expect(tidyLayout(bundle, layout).placements).toEqual([
      { id: townHall, x: 20, y: 20 },
      { id: cannon, x: 10, y: 10 },
    ]);
  });

  it("drops stages a village doesn't have", () => {
    const layout: Layout = {
      townHall: 17,
      placements: [
        { id: cannon, x: 10, y: 10, stage: 2 },
        { id: cannon, x: 14, y: 10 },
      ],
    };
    expect(tidyLayout(bundle, layout).placements).toEqual([{ id: cannon, x: 14, y: 10 }]);
  });
});

describe("Builder Base stages", () => {
  const bb = (key: string) => {
    const found = bundle.items.find((item) => item.key === key && item.village === "builderBase");
    if (!found) throw new Error(`no ${key}`);
    return found.id;
  };
  const allowed = (list: { item: { id: number }; allowed: number }[], id: number) =>
    list.find((p) => p.item.id === id)?.allowed ?? 0;

  it("lists the Builder Base's pieces by Builder Hall, its halls one each", () => {
    const bh10 = layoutPieces(bundle, 10, "builderBase");
    expect(bh10.every((p) => p.item.village === "builderBase")).toBe(true);
    expect(allowed(bh10, bb("builder-hall-bb"))).toBe(1);
    expect(allowed(bh10, bb("ottos-outpost-bb"))).toBe(1);
    expect(allowed(bh10, bb("army-camp-bb"))).toBe(6);
    expect(allowed(layoutPieces(bundle, 5, "builderBase"), bb("ottos-outpost-bb"))).toBe(0);
  });

  it("has a second stage from the Builder Hall level the game data starts it at", () => {
    expect(layoutStages(bundle, 17, "home")).toEqual([1]);
    expect(layoutStages(bundle, 5, "builderBase")).toEqual([1]);
    expect(layoutStages(bundle, 6, "builderBase")).toEqual([1, 2]);
    expect(stageRules(bundle, 5, "builderBase", 1).caps).toEqual([]);
    expect(stageRules(bundle, 5, "builderBase", 2).pieces).toEqual([]);
  });

  it("limits each stage by the game data", () => {
    const one = stageRules(bundle, 9, "builderBase", 1);
    const two = stageRules(bundle, 9, "builderBase", 2);
    expect(allowed(one.pieces, bb("builder-hall-bb"))).toBe(1);
    expect(allowed(two.pieces, bb("builder-hall-bb"))).toBe(0);
    expect(allowed(two.pieces, bb("ottos-outpost-bb"))).toBe(1);
    expect(allowed(one.pieces, bb("army-camp-bb"))).toBe(4);
    expect(allowed(two.pieces, bb("army-camp-bb"))).toBe(2);
    expect(allowed(one.pieces, bb("wall-bb"))).toBe(100);
    expect(allowed(two.pieces, bb("botos-shack-bb"))).toBe(0);
    // Each kind of defense can go in either stage, up to the stage's cap on defenses together.
    expect(allowed(two.pieces, bb("cannon-bb"))).toBe(3);
    expect(one.caps.find((cap) => cap.group === "defenses")).toMatchObject({ max: 14 });
    expect(one.caps.find((cap) => cap.group === "defenses")?.ids.has(bb("cannon-bb"))).toBe(true);
    expect(two.caps.find((cap) => cap.group === "traps")?.ids.has(bb("mine-bb"))).toBe(true);
  });

  it("counts what other stages hold against a stage's room", () => {
    const layout: Layout = {
      townHall: 9,
      village: "builderBase",
      placements: [
        { id: bb("cannon-bb"), x: 0, y: 0 },
        { id: bb("cannon-bb"), x: 4, y: 0 },
        { id: bb("cannon-bb"), x: 0, y: 0, stage: 2 },
      ],
    };
    expect(allowed(stagePieces(bundle, layout, 2).pieces, bb("cannon-bb"))).toBe(1);
    expect(allowed(stagePieces(bundle, layout, 1).pieces, bb("cannon-bb"))).toBe(2);
  });

  it("keeps stages apart when tidying, and holds each to its caps", () => {
    const camp = bb("army-camp-bb");
    const layout: Layout = {
      townHall: 6,
      village: "builderBase",
      placements: [
        { id: bb("builder-hall-bb"), x: 20, y: 20 },
        // The same tiles in another stage are free ground.
        { id: bb("ottos-outpost-bb"), x: 20, y: 20, stage: 2 },
        { id: bb("builder-hall-bb"), x: 0, y: 30, stage: 2 }, // not in stage 2
        ...[0, 3, 6, 9, 12].map((x) => ({ id: camp, x, y: 0 })), // five; stage 1 holds four
        { id: camp, x: 0, y: 0, stage: 2 },
        { id: camp, x: 3, y: 0, stage: 2 }, // a sixth: more than Builder Hall 6 has
      ],
    };
    expect(tidyLayout(bundle, layout)).toEqual({
      townHall: 6,
      village: "builderBase",
      placements: [
        { id: bb("builder-hall-bb"), x: 20, y: 20 },
        { id: bb("ottos-outpost-bb"), x: 20, y: 20, stage: 2 },
        ...[0, 3, 6, 9].map((x) => ({ id: camp, x, y: 0 })),
        { id: camp, x: 0, y: 0, stage: 2 },
      ],
    });
  });
});

describe("layout codes", () => {
  const layout: Layout = {
    townHall: 17,
    placements: [
      { id: townHall, x: 20, y: 20 },
      { id: cannon, x: 10, y: 10 },
      ...Array.from({ length: 30 }, (_, i) => ({ id: wall, x: i, y: 43 })),
      { id: cannon, x: 14, y: 10 },
    ],
  };

  it("round-trips, grouping pieces by kind", () => {
    const code = encodeLayout(layout);
    expect(code).toMatch(/^[\w-]+$/);
    const back = decodeLayout(code);
    expect(back?.townHall).toBe(17);
    expect(placedCounts(back?.placements ?? [])).toEqual(placedCounts(layout.placements));
    expect(back?.placements).toEqual(expect.arrayContaining(layout.placements));
  });

  it("stays short enough for a link with a full base", () => {
    const full: Layout = {
      townHall: 17,
      placements: pieces.flatMap((p, k) =>
        Array.from({ length: p.allowed }, (_, i) => ({ id: p.item.id, x: i % 44, y: k % 44 })),
      ),
    };
    expect(encodeLayout(full).length).toBeLessThan(2000);
  });

  it("rejects anything else", () => {
    expect(decodeLayout("")).toBeNull();
    expect(decodeLayout("not a code!")).toBeNull();
    expect(decodeLayout("AA")).toBeNull(); // version 0
    // A tile off the map.
    expect(decodeLayout(encodeLayout({ townHall: 1, placements: [{ id: 1, x: 50, y: 0 }] }))).toBe(
      null,
    );
    // Cut short.
    expect(decodeLayout(encodeLayout(layout).slice(0, 12))).toBeNull();
  });

  it("round-trips a Builder Base layout with its stages", () => {
    const staged: Layout = {
      townHall: 9,
      village: "builderBase",
      placements: [
        { id: 1_000_100, x: 20, y: 20 },
        { id: 1_000_101, x: 20, y: 20, stage: 2, facing: 90 },
        { id: 1_000_102, x: 3, y: 4, stage: 2, alt: true },
      ],
    };
    expect(decodeLayout(encodeLayout(staged))).toEqual(staged);
    // Home layouts in one stage keep the shorter code, which names no village.
    expect(decodeLayout(encodeLayout(layout))?.village).toBeUndefined();
    expect(decodeLayout(encodeLayout(staged).slice(0, -2))).toBeNull();
  });

  it("reads codes made before ids followed the game files, with their ids corrected", () => {
    // Version 1, Town Hall 9, one Army Camp under its old id (1000008) at (5, 6).
    expect(decodeLayout("AQnIhD0BBQY")).toEqual({
      townHall: 9,
      placements: [{ id: 1_000_000, x: 5, y: 6 }],
    });
    // The same in version 3 is read as stated.
    expect(decodeLayout("AwnAhD0BBQY")).toEqual(decodeLayout("AQnIhD0BBQY"));
    expect(fromLegacyId(1_000_000)).toBe(1_000_001);
    expect(fromLegacyId(4_000_000)).toBe(4_000_000);
  });
});
