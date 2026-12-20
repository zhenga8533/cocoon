import { describe, expect, it } from "vitest";
import {
  memberWarStatus,
  orientWar,
  parseApiTime,
  warAttacks,
  warOutcome,
  warRecord,
} from "../src/war";

describe("parseApiTime", () => {
  it("reads the API's compact UTC times", () => {
    expect(parseApiTime("20261220T123456.000Z")).toBe(Date.UTC(2026, 11, 20, 12, 34, 56));
    expect(parseApiTime("20261220T123456Z")).toBe(Date.UTC(2026, 11, 20, 12, 34, 56));
  });

  it("is undefined for anything else", () => {
    expect(parseApiTime(undefined)).toBeUndefined();
    expect(parseApiTime("2026-12-20T12:34:56Z")).toBeUndefined();
  });
});

describe("warAttacks", () => {
  const hit = { stars: 3, destructionPercentage: 100 };
  const member = (tag: string, mapPosition: number, attacks = 0) => ({
    tag,
    name: tag,
    mapPosition,
    attacks: Array.from({ length: attacks }, () => hit),
  });

  it("counts attacks used and who has some left, by map position", () => {
    const result = warAttacks([member("c", 3, 0), member("a", 1, 2), member("b", 2, 1)], 2);
    expect(result.used).toBe(3);
    expect(result.total).toBe(6);
    expect(result.remaining.map((m) => [m.tag, m.left])).toEqual([
      ["b", 1],
      ["c", 2],
    ]);
  });
});

describe("warRecord", () => {
  it("counts results, with league rounds apart", () => {
    expect(
      warRecord([{ result: "win" }, { result: "lose" }, { result: "win" }, { result: null }, {}]),
    ).toEqual({ wins: 2, losses: 1, ties: 0, league: 2 });
  });
});

describe("warOutcome", () => {
  const side = (stars: number, destructionPercentage: number) => ({ stars, destructionPercentage });
  it("goes by stars, then destruction", () => {
    expect(warOutcome(side(40, 80), side(38, 99))).toBe("win");
    expect(warOutcome(side(40, 80.5), side(40, 90))).toBe("lose");
    expect(warOutcome(side(40, 90), side(40, 90))).toBe("tie");
  });
});

describe("orientWar", () => {
  it("puts the asking clan first", () => {
    const war = { state: "inWar", clan: { tag: "#A" }, opponent: { tag: "#B" } };
    expect(orientWar(war, "#A")).toBe(war);
    expect(orientWar(war, "#B")).toEqual({
      state: "inWar",
      clan: { tag: "#B" },
      opponent: { tag: "#A" },
    });
  });
});

describe("memberWarStatus", () => {
  const members = [
    { tag: "#A", name: "A", mapPosition: 1, attacks: [{ stars: 3, destructionPercentage: 100 }] },
  ];
  it("counts a member's attacks and stars", () => {
    expect(memberWarStatus(members, "#A", 2)).toEqual({ attacks: 1, allowed: 2, stars: 3 });
    expect(memberWarStatus(members, "#B", 2)).toBeNull();
  });
});
