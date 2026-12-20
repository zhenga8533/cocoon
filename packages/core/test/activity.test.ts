import { describe, expect, it } from "vitest";
import {
  type ActivityDay,
  clanGamesPoints,
  counterGain,
  dayKey,
  donationSeasons,
  latestClanGames,
  mergeCounters,
  playedBetween,
  playerCounters,
} from "../src";

describe("playerCounters", () => {
  it("reads the counters that grow with play", () => {
    expect(
      playerCounters({
        donations: 10,
        donationsReceived: 5,
        expLevel: 200,
        attackWins: 3,
        warStars: 900,
        clanCapitalContributions: 50_000,
        achievements: [
          { name: "Games Champion", value: 40_000 },
          { name: "Friend in Need", value: 1 },
        ],
        heroes: [{ level: 90 }, { level: 85 }],
        heroEquipment: [{ level: 18 }],
        troops: [{ level: 11 }],
        spells: [{ level: 7 }],
      }),
    ).toEqual({
      donations: 10,
      donationsReceived: 5,
      expLevel: 200,
      attackWins: 3,
      warStars: 900,
      gamesPoints: 40_000,
      capitalContributions: 50_000,
      upgrades: 211,
    });
  });
});

describe("playedBetween", () => {
  it("sees a counter rise, but not a season reset or a new counter", () => {
    expect(playedBetween({ donations: 10 }, { donations: 11 })).toBe(true);
    expect(playedBetween({ donations: 900, attackWins: 40 }, { donations: 0, attackWins: 0 })).toBe(
      false,
    );
    expect(playedBetween({ donations: 10 }, { donations: 10, warStars: 5 })).toBe(false);
    expect(playedBetween({ upgrades: 500 }, { upgrades: 501 })).toBe(true);
  });

  it("keeps what a narrower look doesn't say", () => {
    expect(mergeCounters({ donations: 1, warStars: 5 }, { donations: 2 })).toEqual({
      donations: 2,
      warStars: 5,
    });
  });
});

const day = (d: string, counters: ActivityDay["counters"]): ActivityDay => ({ day: d, counters });

describe("donationSeasons", () => {
  it("starts a season when donations fall", () => {
    expect(
      donationSeasons([
        day("2026-11-20", { donations: 100, donationsReceived: 50 }),
        day("2026-11-24", { donations: 400, donationsReceived: 90 }),
        day("2026-11-25", { donations: 3, donationsReceived: 0 }),
        day("2026-11-26", { warStars: 4 }),
        day("2026-11-30", { donations: 80, donationsReceived: 20 }),
      ]),
    ).toEqual([
      { from: "2026-11-20", to: "2026-11-24", donations: 400, received: 90 },
      { from: "2026-11-25", to: "2026-11-30", donations: 80, received: 20 },
    ]);
  });
});

describe("Clan Games", () => {
  it("finds the latest games to have started", () => {
    expect(latestClanGames(Date.UTC(2026, 11, 20))).toEqual({ month: "2026-11", running: false });
    expect(latestClanGames(Date.UTC(2026, 11, 23))).toEqual({ month: "2026-12", running: true });
    expect(latestClanGames(Date.UTC(2027, 0, 5))).toEqual({ month: "2026-12", running: false });
  });

  it("counts the points scored between the day before and the end", () => {
    const days = [
      day("2026-11-20", { gamesPoints: 10_000 }),
      day("2026-11-21", { gamesPoints: 10_000 }),
      day("2026-11-24", { gamesPoints: 11_500 }),
      day("2026-12-03", { gamesPoints: 14_000 }),
      day("2026-12-23", { gamesPoints: 15_000 }),
    ];
    expect(clanGamesPoints(days, "2026-11")).toBe(4000);
    expect(clanGamesPoints(days, "2026-12")).toBe(1000);
    // Nothing seen before October's games.
    expect(clanGamesPoints(days, "2026-10")).toBeNull();
  });
});

describe("counterGain", () => {
  const days = [
    day("2026-11-01", { capitalContributions: 1000 }),
    day("2026-11-15", { capitalContributions: 4000 }),
    day("2026-12-01", { capitalContributions: 6000 }),
  ];

  it("measures from the last look on or before the day", () => {
    expect(counterGain(days, "capitalContributions", "2026-11-20")).toEqual({
      gain: 2000,
      from: "2026-11-15",
    });
  });

  it("falls back to the first look", () => {
    expect(counterGain(days, "capitalContributions", "2026-10-01")).toEqual({
      gain: 5000,
      from: "2026-11-01",
    });
    expect(counterGain(days, "warStars", "2026-10-01")).toBeNull();
  });

  it("names days in UTC", () => {
    expect(dayKey(Date.UTC(2026, 11, 20, 23, 59))).toBe("2026-12-20");
  });
});
