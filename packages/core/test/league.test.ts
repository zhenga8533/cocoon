import { describe, expect, it } from "vitest";
import { leagueStandings } from "../src/league";

const side = (tag: string, stars: number, destructionPercentage: number) => ({
  tag,
  stars,
  destructionPercentage,
});

describe("leagueStandings", () => {
  it("ranks by stars with a win bonus, then destruction", () => {
    const table = leagueStandings(
      ["#A", "#B", "#C", "#D"],
      [
        { state: "warEnded", clan: side("#A", 30, 80), opponent: side("#B", 32, 85) },
        { state: "warEnded", clan: side("#C", 25, 70), opponent: side("#D", 25, 60) },
        // Under way: the stars so far count, the result doesn't yet.
        { state: "inWar", clan: side("#B", 5, 20), opponent: side("#C", 9, 30) },
        // Not started: nothing counts.
        { state: "preparation", clan: side("#A", 0, 0), opponent: side("#D", 0, 0) },
      ],
    );
    expect(table.map((row) => [row.tag, row.stars, row.wins, row.losses, row.played])).toEqual([
      ["#B", 47, 1, 0, 2],
      ["#C", 44, 1, 0, 2],
      ["#A", 30, 0, 1, 1],
      ["#D", 25, 0, 1, 1],
    ]);
    expect(table[0]?.destruction).toBe(105);
  });

  it("breaks a tie in stars on destruction and counts drawn wars", () => {
    const table = leagueStandings(
      ["#A", "#B"],
      [{ state: "warEnded", clan: side("#A", 30, 80), opponent: side("#B", 30, 80) }],
    );
    expect(table.map((row) => [row.tag, row.stars, row.ties])).toEqual([
      ["#A", 30, 1],
      ["#B", 30, 1],
    ]);
  });
});
