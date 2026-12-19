import { describe, expect, it } from "vitest";
import { artUrl, GameArtManifest, resourceArtKey } from "../src/index";

const art = GameArtManifest.parse({
  version: 2,
  fingerprint: "475cb6a2d13043762034ddd6a198bad23e0782eb",
  icons: {
    archer: { 1: "icons/archer.0123456789ab.webp" },
    "gold-mine": {
      1: "icons/gold-mine.000000000001.webp",
      4: "icons/gold-mine.000000000004.webp",
    },
    "army-camp": { 5: "icons/army-camp.000000000005.webp" },
  },
});

describe("artUrl", () => {
  it("serves the icon from the app", () => {
    expect(artUrl(art, "archer", 13)).toBe("/game/icons/archer.0123456789ab.webp");
  });

  it("picks the icon of the closest level at or below", () => {
    const at = (level: number) => artUrl(art, "gold-mine", level);
    expect([at(1), at(3), at(4), at(9)]).toEqual([
      "/game/icons/gold-mine.000000000001.webp",
      "/game/icons/gold-mine.000000000001.webp",
      "/game/icons/gold-mine.000000000004.webp",
      "/game/icons/gold-mine.000000000004.webp",
    ]);
  });

  it("uses the lowest icon below the first level that has one", () => {
    expect(artUrl(art, "army-camp", 2)).toBe("/game/icons/army-camp.000000000005.webp");
  });

  it("returns null for items without art", () => {
    expect(artUrl(art, "mortar")).toBeNull();
  });

  it("rejects icon paths outside the icon folder", () => {
    expect(
      GameArtManifest.safeParse({
        version: 2,
        fingerprint: art.fingerprint,
        icons: { archer: { 1: "../index.html" } },
      }).success,
    ).toBe(false);
  });
});

describe("resourceArtKey", () => {
  it("kebab-cases resource names", () => {
    expect(resourceArtKey("gold")).toBe("resource-gold");
    expect(resourceArtKey("darkElixir")).toBe("resource-dark-elixir");
  });
});
