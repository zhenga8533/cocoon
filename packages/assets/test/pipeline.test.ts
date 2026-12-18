import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  artFileName,
  buildManifest,
  ICON_SIZE,
  parseRawName,
  processIcon,
} from "../pipeline/process.ts";
import { ART_FILE, ManifestFile, resourceArtKey } from "../src/index.ts";

/** A transparent canvas with an opaque square in the middle, as a PNG. */
async function paddedSquare(canvas: number, square: number) {
  const inner = await sharp({
    create: { width: square, height: square, channels: 4, background: "#e0a020" },
  })
    .png()
    .toBuffer();
  return sharp({
    create: {
      width: canvas,
      height: canvas,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: inner, gravity: "centre" }])
    .png()
    .toBuffer();
}

describe("parseRawName", () => {
  it("reads a key and an optional level", () => {
    expect(parseRawName("town-hall@14.png")).toEqual({ key: "town-hall", level: 14 });
    expect(parseRawName("barbarian-king.webp")).toEqual({ key: "barbarian-king", level: 1 });
    expect(parseRawName("Resource-Gold.PNG")).toEqual({ key: "resource-gold", level: 1 });
  });

  it("ignores files that don't follow the naming", () => {
    expect(parseRawName("Town Hall 14.png")).toBeNull();
    expect(parseRawName("cannon@0.png")).toBeNull();
    expect(parseRawName("notes.txt")).toBeNull();
    expect(parseRawName(".DS_Store")).toBeNull();
  });
});

describe("processIcon", () => {
  it("trims transparent edges and fits the icon size", async () => {
    const out = await processIcon(await paddedSquare(1000, 600));
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(ICON_SIZE);
    expect(meta.height).toBe(ICON_SIZE);
  });

  it("doesn't enlarge small art", async () => {
    const out = await processIcon(await paddedSquare(100, 40));
    expect((await sharp(out).metadata()).width).toBe(40);
  });
});

describe("artFileName", () => {
  it("names files by content", () => {
    const a = artFileName({ key: "cannon", level: 5 }, Buffer.from("one"));
    expect(a).toMatch(ART_FILE);
    expect(a.startsWith("cannon-5.")).toBe(true);
    expect(artFileName({ key: "cannon", level: 5 }, Buffer.from("one"))).toBe(a);
    expect(artFileName({ key: "cannon", level: 5 }, Buffer.from("two"))).not.toBe(a);
  });
});

describe("buildManifest", () => {
  it("groups levels by key, sorted, and validates", () => {
    const manifest = buildManifest([
      { key: "cannon", level: 9, file: "cannon-9.000000000009.webp" },
      { key: "archer-tower", level: 1, file: "archer-tower-1.000000000001.webp" },
      { key: "cannon", level: 1, file: "cannon-1.000000000001.webp" },
    ]);
    expect(Object.keys(manifest.icons)).toEqual(["archer-tower", "cannon"]);
    expect(Object.keys(manifest.icons.cannon ?? {})).toEqual(["1", "9"]);
    expect(ManifestFile.parse(manifest)).toEqual(manifest);
  });

  it("refuses two images for the same level", () => {
    expect(() =>
      buildManifest([
        { key: "cannon", level: 1, file: "cannon-1.000000000001.webp" },
        { key: "cannon", level: 1, file: "cannon-1.000000000002.webp" },
      ]),
    ).toThrow(/cannon level 1/);
  });
});

describe("resourceArtKey", () => {
  it("turns resource names into art keys", () => {
    expect(resourceArtKey("gold")).toBe("resource-gold");
    expect(resourceArtKey("darkElixir")).toBe("resource-dark-elixir");
  });
});
