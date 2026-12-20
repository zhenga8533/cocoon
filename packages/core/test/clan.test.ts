import { describe, expect, it } from "vitest";
import { clanTotals, townHallMix } from "../src/clan";

const member = (townHallLevel: number | undefined, donations = 0, donationsReceived = 0) => ({
  townHallLevel,
  donations,
  donationsReceived,
});

describe("townHallMix", () => {
  it("counts members per Town Hall, highest first", () => {
    const mix = townHallMix([member(14), member(17), member(14), member(undefined), member(9)]);
    expect(mix).toEqual([
      { townHall: 17, count: 1 },
      { townHall: 14, count: 2 },
      { townHall: 9, count: 1 },
    ]);
  });

  it("is empty for no members", () => {
    expect(townHallMix([])).toEqual([]);
  });
});

describe("clanTotals", () => {
  it("adds up donations and averages Town Halls over members that have one", () => {
    expect(clanTotals([member(14, 100, 20), member(16, 50, 80), member(undefined, 5, 0)])).toEqual({
      donations: 155,
      donationsReceived: 100,
      averageTownHall: 15,
    });
  });

  it("has no average without Town Halls", () => {
    expect(clanTotals([]).averageTownHall).toBeUndefined();
  });
});
