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
  occupancy,
  placedCounts,
  tidyLayout,
} from "../src/layout";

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
    expect(tidyLayout(layout, pieces).placements).toEqual([
      { id: townHall, x: 20, y: 20 },
      { id: cannon, x: 10, y: 10 },
    ]);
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
});
