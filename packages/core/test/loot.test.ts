import type { GameDataBundle, LootRules } from "@cocoon/game-data";
import realBundle from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { availableLoot, fullStorage, hallDifferencePercent, warLoot } from "../src/loot";

const rules: LootRules = {
  byHall: [
    { storagePercent: 20, storageCap: 1_000, darkStoragePercent: 6, darkStorageCap: 100 },
    { storagePercent: 10, storageCap: 50_000, darkStoragePercent: 5, darkStorageCap: 1_000 },
  ],
  collectorPercent: 50,
  darkCollectorPercent: 75,
  hallDifference: { offset: 2, percent: [200, 150, 100, 50, 5] },
};

describe("hallDifferencePercent", () => {
  it("rewards attacking up and penalises attacking down, holding at the ends", () => {
    expect(hallDifferencePercent(rules, 10, 10)).toBe(100);
    expect(hallDifferencePercent(rules, 9, 10)).toBe(150);
    expect(hallDifferencePercent(rules, 11, 10)).toBe(50);
    expect(hallDifferencePercent(rules, 15, 10)).toBe(5);
    expect(hallDifferencePercent(rules, 1, 10)).toBe(200);
  });
});

describe("warLoot", () => {
  it("is set by the base attacked, holding at the ends", () => {
    const real = (realBundle as unknown as GameDataBundle).loot as LootRules;
    expect(warLoot(real, 3)).toEqual({ gold: 6_250, elixir: 6_250, darkElixir: 0 });
    expect(warLoot(real, 18)).toEqual({ gold: 180_000, elixir: 180_000, darkElixir: 1_150 });
    expect(warLoot(real, 99)).toEqual(warLoot(real, real.byHall.length));
  });

  it("is unknown in game data from before it was read", () => {
    expect(warLoot(rules, 1)).toBeUndefined();
  });
});

describe("availableLoot", () => {
  const village = {
    storages: { gold: 100_000, elixir: 1_000_000, darkElixir: 10_000 },
    collectors: { gold: 2_000, elixir: 0, darkElixir: 400 },
  };

  it("takes a capped share of storages and a share of collectors", () => {
    expect(availableLoot(rules, village, 2, 2)).toEqual({
      // 10% of 100,000, plus half of 2,000.
      gold: 11_000,
      // 10% of 1,000,000 is over the 50,000 cap.
      elixir: 50_000,
      // 5% of 10,000, plus three quarters of 400.
      darkElixir: 800,
    });
  });

  it("scales the whole by the Town Hall gap", () => {
    expect(availableLoot(rules, village, 2, 3)).toEqual({
      gold: 5_500,
      elixir: 25_000,
      darkElixir: 400,
    });
  });

  it("uses the defender's Town Hall caps", () => {
    expect(availableLoot(rules, village, 1, 1).elixir).toBe(1_000);
  });
});

describe("fullStorage", () => {
  it("adds up the Town Hall and maxed storages", () => {
    const bundle = realBundle as GameDataBundle;
    const full = fullStorage(bundle, 1);
    // Town Hall 1 has its own storage and one gold and one elixir storage, no dark elixir.
    expect(full.darkElixir).toBe(0);
    expect(full.gold).toBeGreaterThan(0);
    expect(fullStorage(bundle, 17).darkElixir).toBeGreaterThan(fullStorage(bundle, 9).darkElixir);
  });
});
