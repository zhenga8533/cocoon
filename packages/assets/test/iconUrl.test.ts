import { describe, expect, it } from "vitest";
import mapFile from "../data/fankit.json" with { type: "json" };
import {
  ArtMap,
  artFile,
  artUrl,
  artWidth,
  FANKIT_CDN,
  GameArtManifest,
  iconUrl,
  resourceArtKey,
} from "../src/index";

const map: ArtMap = {
  version: 1,
  icons: {
    cannon: { 1: "aaaaaa.png", 5: "bbbbbb.png", 9: "cccccc.png" },
    "army-camp": { 5: "dddddd.png", 9: "eeeeee.png" },
    archer: { 0: "icon01.png", 13: "ffffff.png" },
  },
};

describe("artFile", () => {
  it("uses the closest lower level with its own art", () => {
    expect(artFile(map, "cannon", 1)).toBe("aaaaaa.png");
    expect(artFile(map, "cannon", 7)).toBe("bbbbbb.png");
    expect(artFile(map, "cannon", 21)).toBe("cccccc.png");
  });

  it("uses the first image below the first level with art", () => {
    expect(artFile(map, "army-camp", 2)).toBe("dddddd.png");
  });

  it("uses level-less art until a level has its own", () => {
    expect(artFile(map, "archer", 4)).toBe("icon01.png");
    expect(artFile(map, "archer", 13)).toBe("ffffff.png");
  });

  it("returns null for items without art", () => {
    expect(artFile(map, "mortar")).toBeNull();
  });
});

describe("iconUrl", () => {
  it("links to the Fan Kit CDN at a sharp width, as WebP", () => {
    expect(iconUrl(map, "cannon", 7, 28)).toBe(`${FANKIT_CDN}bbbbbb.png?width=64&format=webp`);
    expect(iconUrl(map, "cannon", 7, 64)).toBe(`${FANKIT_CDN}bbbbbb.png?width=128&format=webp`);
    expect(iconUrl(map, "mortar")).toBeNull();
  });

  it("asks for a few widths only", () => {
    expect([8, 16, 32, 33, 100, 400].map(artWidth)).toEqual([64, 64, 64, 128, 256, 512]);
  });
});

describe("resourceArtKey", () => {
  it("kebab-cases resource names", () => {
    expect(resourceArtKey("gold")).toBe("resource-gold");
    expect(resourceArtKey("darkElixir")).toBe("resource-dark-elixir");
  });
});

describe("data/fankit.json", () => {
  const parsed = ArtMap.parse(mapFile);

  it("covers the main buildings at every level they're shown at", () => {
    for (const key of ["town-hall", "builders-hut", "laboratory", "pet-house", "cannon"]) {
      expect(artFile(parsed, key, 1), key).not.toBeNull();
    }
    expect(Object.keys(parsed.icons).length).toBeGreaterThan(120);
  });
});

describe("artUrl", () => {
  const game = GameArtManifest.parse({
    version: 2,
    fingerprint: "475cb6a2d13043762034ddd6a198bad23e0782eb",
    icons: {
      archer: { 1: "icons/archer.0123456789ab.webp" },
      "gold-mine": {
        1: "icons/gold-mine.000000000001.webp",
        4: "icons/gold-mine.000000000004.webp",
      },
    },
  });

  it("prefers the game's own icon", () => {
    expect(artUrl({ game, fankit: map }, "archer", 13)).toBe(
      "/game/icons/archer.0123456789ab.webp",
    );
  });

  it("picks the icon of the closest level at or below", () => {
    const at = (level: number) => artUrl({ game, fankit: null }, "gold-mine", level);
    expect([at(1), at(3), at(4), at(9)]).toEqual([
      "/game/icons/gold-mine.000000000001.webp",
      "/game/icons/gold-mine.000000000001.webp",
      "/game/icons/gold-mine.000000000004.webp",
      "/game/icons/gold-mine.000000000004.webp",
    ]);
  });

  it("falls back to Fan Kit art, then to nothing", () => {
    expect(artUrl({ game, fankit: map }, "cannon", 5, 32)).toBe(
      `${FANKIT_CDN}bbbbbb.png?width=64&format=webp`,
    );
    expect(artUrl({ game: null, fankit: null }, "cannon")).toBeNull();
  });

  it("rejects icon paths outside the icon folder", () => {
    expect(
      GameArtManifest.safeParse({
        version: 2,
        fingerprint: game.fingerprint,
        icons: { archer: { 1: "../index.html" } },
      }).success,
    ).toBe(false);
  });
});
