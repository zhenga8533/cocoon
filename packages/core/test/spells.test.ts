import { describe, expect, it } from "vitest";
import { earthquakeShare, spellHitDamage, zapQuake } from "../src/spells";

const lightning = { hits: 1, damage: 500 };
const earthquake = { hits: 5, buildingPermil: 50 }; // 25% of max hitpoints

describe("earthquakeShare", () => {
  it("takes a quarter first, then a third, a fifth… of that", () => {
    expect(earthquakeShare(earthquake, 1)).toBeCloseTo(0.25);
    expect(earthquakeShare(earthquake, 2)).toBeCloseTo(0.25 / 3);
    expect(earthquakeShare(earthquake, 3)).toBeCloseTo(0.05);
  });

  it("is nothing for a spell without building damage", () => {
    expect(earthquakeShare(lightning, 1)).toBe(0);
  });
});

describe("spellHitDamage", () => {
  it("multiplies damage by hits", () => {
    expect(spellHitDamage({ hits: 3, damage: 100 })).toBe(300);
    expect(spellHitDamage(earthquake)).toBe(0);
  });
});

describe("zapQuake", () => {
  const base = { lightning, earthquake, lightningSpace: 1, earthquakeSpace: 1 };

  it("lists the Lightning spells needed after each number of Earthquakes", () => {
    // 2,000 hitpoints: 4 zaps; 1,500 left after one quake (3 zaps). A second quake leaves 1,333,
    // still 3 zaps, so it isn't worth listing.
    expect(zapQuake({ ...base, hitpoints: 2_000, maxSpace: 5 })).toEqual([
      { earthquakes: 0, lightnings: 4, space: 4 },
      { earthquakes: 1, lightnings: 3, space: 4 },
    ]);
  });

  it("counts a total that lands exactly on the hitpoints as enough", () => {
    expect(zapQuake({ ...base, hitpoints: 1_000, maxSpace: 2 })[0]).toEqual({
      earthquakes: 0,
      lightnings: 2,
      space: 2,
    });
  });

  it("leaves out mixes that don't fit", () => {
    // 4,000 hitpoints: 8 zaps alone is too many; one quake leaves 3,000 (6 zaps); more quakes
    // save a zap only at the cost of more room than that.
    expect(zapQuake({ ...base, hitpoints: 4_000, maxSpace: 7 })).toEqual([
      { earthquakes: 1, lightnings: 6, space: 7 },
    ]);
  });
});
