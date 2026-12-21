import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GameDataBundle } from "../src/index.ts";

// Checks the committed bundle, so a bad data update fails CI instead of reaching the app.
const path = new URL("../data/game-data.json", import.meta.url);

describe.runIf(existsSync(path))("committed game-data.json", () => {
  const bundle = GameDataBundle.parse(JSON.parse(readFileSync(path, "utf8")));

  it("has unique ids and keys", () => {
    expect(new Set(bundle.items.map((i) => i.id)).size).toBe(bundle.items.length);
    expect(new Set(bundle.items.map((i) => i.key)).size).toBe(bundle.items.length);
  });

  it("numbers every item's levels one at a time, from 1 but for late Builder Base units", () => {
    for (const item of bundle.items) {
      const first = item.levels[0]?.level ?? 1;
      expect(
        item.levels.map((l) => l.level),
        item.key,
      ).toEqual(item.levels.map((_, i) => first + i));
      const lateUnit =
        item.village === "builderBase" && (item.kind === "troop" || item.kind === "hero");
      if (!lateUnit) expect(first, item.key).toBe(1);
    }
    const copter = bundle.items.find((i) => i.key === "battle-copter-bb-hero");
    expect(copter?.levels[0]?.level).toBe(15);
  });

  it("never lowers the hall requirement of research from one level to the next", () => {
    const research = new Set(["troop", "spell", "hero", "pet", "equipment"]);
    for (const item of bundle.items.filter((i) => research.has(i.kind))) {
      const halls = item.levels.map((l) => l.hallLevel);
      expect(halls, item.key).toEqual([...halls].sort((a, b) => a - b));
    }
  });

  it("covers every kind in the home village", () => {
    const kinds = new Set(bundle.items.filter((i) => i.village === "home").map((i) => i.kind));
    expect([...kinds].sort()).toEqual(
      ["building", "equipment", "guardian", "hero", "pet", "spell", "trap", "troop"].sort(),
    );
  });
});
