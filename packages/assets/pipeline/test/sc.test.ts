import { describe, expect, it } from "vitest";
import { RenderError, renderExport, TextureCache } from "../render.ts";
import { readSc, ScFormatError } from "../sc.ts";
import { buildSc, ktx, type Scene, type Vertex, voidExtent } from "./sc-fixtures.ts";

const NONE = 0xffff;

/** A 10x10 quad (as a triangle strip) showing block `n` of the 16x4 texture. */
const quad = (n: number): Vertex[] => {
  const u0 = (n * 4 + 1) / 16;
  const u1 = (n * 4 + 3) / 16;
  return [
    { x: 0, y: 0, u: u0, v: 0.25 },
    { x: 10, y: 0, u: u1, v: 0.25 },
    { x: 0, y: 10, u: u0, v: 0.75 },
    { x: 10, y: 10, u: u1, v: 0.75 },
  ];
};

// Red, green and blue squares side by side; the blue one is a named instance (`badge`), which
// the game would fill in at run time, so it must not be drawn.
const scene: Scene = {
  strings: ["", "icon_test", "badge"],
  shapes: [
    { id: 1, texture: 0, vertices: quad(0) },
    { id: 2, texture: 0, vertices: quad(1) },
    { id: 3, texture: 0, vertices: quad(2) },
  ],
  clips: [
    {
      id: 10,
      // red, green, blue (named), red again drawn additively, a text field, a mask
      children: [1, 2, 3, 1, 50, 60],
      names: [0, 0, 2, 0, 0, 0],
      blend: [0, 0, 0, 8, 0, 0],
      elements: [
        [0, NONE, 0], // red at half alpha
        [1, 0, NONE], // green moved right
        [2, 1, NONE], // blue (named) further right
        [3, 0, NONE], // red added onto green: yellow
        [4, NONE, NONE],
        [5, NONE, NONE],
      ],
    },
  ],
  matrices: [
    [1, 0, 0, 1, 10, 0],
    [1, 0, 0, 1, 20, 0],
  ],
  colors: [[255, 255, 255, 128, 0, 0, 0]],
  masks: [60],
  exports: [[1, 10]],
  texture: ktx(16, 4, [
    voidExtent([255, 0, 0, 255]),
    voidExtent([0, 255, 0, 255]),
    voidExtent([0, 0, 255, 255]),
    voidExtent([255, 255, 255, 255]),
  ]),
  textureSize: [16, 4],
};

const pixel = (drawn: { width: number; rgba: Uint8Array }, x: number, y: number) => [
  ...drawn.rgba.subarray((y * drawn.width + x) * 4, (y * drawn.width + x) * 4 + 4),
];

describe("readSc", () => {
  it("reads exports, shapes, clips, masks and textures", () => {
    const sc = readSc(buildSc(scene));
    expect(sc.exports.get("icon_test")).toBe(10);
    expect(sc.shapes.get(1)?.[0]?.count).toBe(4);
    expect(sc.clips.get(10)?.names).toEqual(["", "", "badge", "", "", ""]);
    expect(sc.clips.get(10)?.blend).toEqual([0, 0, 0, 8, 0, 0]);
    expect([...(sc.clips.get(10)?.elements.subarray(0, 3) ?? [])]).toEqual([0, NONE, 0]);
    expect(sc.masks.has(60)).toBe(true);
    expect(sc.textures[0]?.width).toBe(16);
    expect(sc.banks[0]?.colors.length).toBe(7);
  });

  it("refuses other files and versions", () => {
    expect(() => readSc(new Uint8Array(16))).toThrow(ScFormatError);
    const v5 = buildSc(scene);
    v5[2] = 5;
    expect(() => readSc(v5)).toThrow(/version 5/);
  });
});

describe("renderExport", () => {
  const sc = readSc(buildSc(scene));
  const drawn = renderExport(sc, "icon_test", 40, new TextureCache(sc));

  it("fits the drawn art, leaving out named instances", () => {
    // Red and green span 20x10 units; the named blue square would make it 30 wide.
    expect([drawn.width, drawn.height]).toEqual([40, 20]);
  });

  it("applies matrices, colour transforms and additive blending", () => {
    const [r, g, b, a] = pixel(drawn, 5, 10);
    expect([r, g, b]).toEqual([255, 0, 0]);
    expect(a).toBeGreaterThanOrEqual(127);
    expect(a).toBeLessThanOrEqual(129);
    expect(pixel(drawn, 30, 10)).toEqual([255, 255, 0, 255]);
  });

  it("reports what it could not draw", () => {
    expect(drawn.warnings).toEqual(["skipped a mask"]);
  });

  it("fails on unknown exports", () => {
    expect(() => renderExport(sc, "nope", 40, new TextureCache(sc))).toThrow(RenderError);
  });
});
