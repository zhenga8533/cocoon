import { describe, expect, it } from "vitest";
import {
  RenderError,
  renderExport,
  renderLayers,
  restingFrame,
  TextureCache,
  texturesOf,
} from "../render.ts";
import { readSc, ScFormatError } from "../sc.ts";
import { readSctx } from "../sctx.ts";
import { buildSc, ktx, type Scene, sctx, type Vertex, voidExtent } from "./sc-fixtures.ts";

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

// Red, green and blue squares side by side; the blue one is a named instance (`progress_bar`),
// which the game shows only at run time, so it must not be drawn.
const scene: Scene = {
  strings: ["", "icon_test", "progress_bar"],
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
    expect(sc.clips.get(10)?.names).toEqual(["", "", "progress_bar", "", "", ""]);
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

  it("fits the drawn art, leaving out run-time layers", () => {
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

const WHITE = 3;
/** A scene drawing named children: `turret` as it is, `resource` at its last (full) frame. */
const layered: Scene = {
  ...scene,
  strings: ["", "storage", "turret", "resource", "ground", "shade", "fading"],
  shapes: [
    { id: 1, texture: 0, vertices: quad(0) },
    { id: 2, texture: 0, vertices: quad(1) },
    { id: 3, texture: 0, vertices: quad(2) },
    { id: 4, texture: 0, vertices: quad(WHITE) },
  ],
  clips: [
    // The fill level: empty at frame 0, blue at frame 1, at x 10..20.
    { id: 20, children: [3], elements: [[0, 0, NONE]], frames: [0, 1] },
    {
      id: 21,
      children: [1, 20, 2],
      names: [2, 3, 0],
      elements: [
        [0, NONE, NONE],
        [1, NONE, NONE],
      ],
    },
    // White ground, and red to multiply over it (named `shade`, which no rule hides).
    { id: 22, children: [4], elements: [[0, NONE, NONE]] },
    { id: 23, children: [1], blend: [3], names: [5], elements: [[0, NONE, NONE]] },
    // An intro: the named `turret` fades in (half alpha) behind a sparkle, then rests.
    {
      id: 24,
      children: [2, 1],
      names: [2, 0],
      elements: [
        [0, NONE, 0],
        [1, NONE, NONE],
        [0, NONE, NONE],
      ],
      frames: [2, 1],
    },
  ],
  exports: [
    [1, 21],
    [4, 22],
    [5, 23],
    [6, 24],
  ],
};

describe("named layers and frames", () => {
  const sc = readSc(buildSc(layered));
  const textures = new TextureCache(sc);

  it("draws parts the rules don't hide, and storages full", () => {
    const drawn = renderExport(sc, "storage", 20, textures);
    expect([drawn.width, drawn.height]).toEqual([20, 10]);
    expect(pixel(drawn, 5, 5)).toEqual([255, 0, 0, 255]);
    expect(pixel(drawn, 15, 5)).toEqual([0, 0, 255, 255]);
  });

  it("draws layers bottom first, multiplying where asked", () => {
    const drawn = renderLayers(
      [
        { sc, textures, name: "ground" },
        { sc, textures, name: "shade" },
      ],
      10,
    );
    expect(pixel(drawn, 5, 5)).toEqual([255, 0, 0, 255]);
  });

  it("draws intro animations at rest, where their named parts have faded in", () => {
    expect(restingFrame(sc, 24)).toBe(1);
    expect(restingFrame(sc, 21)).toBe(0);
    const drawn = renderExport(sc, "fading", 10, textures);
    expect(pixel(drawn, drawn.width / 2, drawn.height / 2)[3]).toBe(255);
  });

  it("lists the textures an export uses", () => {
    expect([...texturesOf(sc, "storage")]).toEqual([0]);
    expect(texturesOf(sc, "nope").size).toBe(0);
  });
});

describe("external textures", () => {
  const blocks = [voidExtent([255, 0, 0, 255]), voidExtent([0, 0, 255, 255])];

  it("reads .sctx files, plain and compressed, wherever the aligned data falls", () => {
    for (const [compress, mipTableSize] of [
      [false, 8],
      [true, 8],
      [false, 12],
      [false, 4],
    ] as const) {
      const texture = readSctx(sctx(8, 4, blocks, compress, mipTableSize));
      expect([texture.width, texture.height]).toEqual([8, 4]);
      const texel = [0, 0, 0, 0];
      texture.texel(6, 1, texel);
      expect(texel).toEqual([0, 0, 255, 255]);
      expect(texture.errors).toBe(0);
    }
  });

  it("loads a texture kept outside the .sc file through the loader", () => {
    const sc = readSc(buildSc({ ...scene, texture: "test_0.sctx" }));
    expect(sc.textures[0]).toMatchObject({ external: "test_0.sctx", width: 16 });
    const loaded: string[] = [];
    const file = sctx(16, 4, [...blocks, ...blocks]);
    const textures = new TextureCache(sc, (name) => {
      loaded.push(name);
      return readSctx(file);
    });
    expect(pixel(renderExport(sc, "icon_test", 40, textures), 5, 10)[0]).toBe(255);
    expect(loaded).toEqual(["test_0.sctx"]);
    expect(() => renderExport(sc, "icon_test", 40, new TextureCache(sc))).toThrow(RenderError);
  });
});
