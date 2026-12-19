import { describe, expect, it } from "vitest";
import {
  AstcTexture,
  decodeBlock,
  iseBitCount,
  LEVELS,
  partitionOf,
  QUINTS,
  TRITS,
  unquantColor,
  unquantWeight,
} from "../astc.ts";
import { ktx, voidExtent } from "./sc-fixtures.ts";

const method = (levels: number) => LEVELS.indexOf(levels);

/** Every encodable (d, m) pair of a method. */
function values(index: number): [number, number][] {
  const levels = LEVELS[index] as number;
  const base = levels % 3 === 0 ? 3 : levels % 5 === 0 ? 5 : 1;
  const bits = Math.log2(levels / base);
  const out: [number, number][] = [];
  for (let d = 0; d < base; d++) for (let m = 0; m < 2 ** bits; m++) out.push([d, m]);
  return out;
}

describe("integer sequence encoding", () => {
  it("counts bits like the spec", () => {
    expect(iseBitCount(16, method(8))).toBe(48); // 3 bits each
    expect(iseBitCount(5, method(3))).toBe(8); // one trit block
    expect(iseBitCount(3, method(5))).toBe(7); // one quint block
    expect(iseBitCount(4, method(12))).toBe(8 + Math.ceil(32 / 5)); // 2 bits + 4 trits
    expect(iseBitCount(2, method(20))).toBe(4 + Math.ceil(14 / 3)); // 2 bits + 2 quints
  });

  it("decodes every trit and quint combination", () => {
    expect(new Set(TRITS.map(String)).size).toBe(3 ** 5);
    expect(new Set(QUINTS.map(String)).size).toBe(5 ** 3);
    expect(TRITS.flat().every((t) => t >= 0 && t <= 2)).toBe(true);
    expect(QUINTS.flat().every((q) => q >= 0 && q <= 4)).toBe(true);
  });
});

describe("unquantisation", () => {
  it("spreads colour values over 0..255", () => {
    // Colour endpoints use 6 levels or more.
    for (let index = method(6); index < LEVELS.length; index++) {
      const out = new Set(values(index).map(([d, m]) => unquantColor(index, m, d)));
      expect(out.size, `${LEVELS[index]} levels`).toBe(LEVELS[index]);
      expect(Math.min(...out)).toBe(0);
      expect(Math.max(...out)).toBe(255);
    }
  });

  it("spreads weights over 0..64", () => {
    for (let index = 0; index <= method(32); index++) {
      const out = new Set(values(index).map(([d, m]) => unquantWeight(index, m, d)));
      expect(out.size, `${LEVELS[index]} levels`).toBe(LEVELS[index]);
      expect(Math.min(...out)).toBe(0);
      expect(Math.max(...out)).toBe(64);
    }
  });
});

describe("blocks", () => {
  it("decodes a void-extent block to its colour", () => {
    const out = new Uint8Array(4 * 4 * 4);
    expect(decodeBlock(voidExtent([10, 200, 30, 128]), 4, 4, out)).toBe(true);
    expect([...out.subarray(0, 4)]).toEqual([10, 200, 30, 128]);
    expect([...out.subarray(60, 64)]).toEqual([10, 200, 30, 128]);
  });

  it("reports reserved block modes as errors, in magenta", () => {
    const out = new Uint8Array(4 * 4 * 4);
    expect(decodeBlock(new Uint8Array(16), 4, 4, out)).toBe(false);
    expect([...out.subarray(0, 4)]).toEqual([255, 0, 255, 255]);
  });

  it("assigns texels to valid partitions", () => {
    for (const count of [2, 3, 4]) {
      const seen = new Set<number>();
      for (let seed = 0; seed < 1024; seed++) {
        for (let y = 0; y < 4; y++)
          for (let x = 0; x < 4; x++) seen.add(partitionOf(seed, x, y, count, true));
      }
      expect([...seen].sort()).toEqual([...Array(count).keys()]);
    }
  });
});

describe("AstcTexture", () => {
  it("reads a KTX container and samples texels by block", () => {
    const texture = AstcTexture.fromKtx(
      ktx(8, 4, [voidExtent([255, 0, 0, 255]), voidExtent([0, 0, 255, 255])]),
    );
    expect([texture.width, texture.height]).toEqual([8, 4]);
    const texel = [0, 0, 0, 0];
    texture.texel(1, 1, texel);
    expect(texel).toEqual([255, 0, 0, 255]);
    texture.texel(6, 3, texel);
    expect(texel).toEqual([0, 0, 255, 255]);
    texture.texel(100, -5, texel); // clamped to the edge
    expect(texel).toEqual([0, 0, 255, 255]);
    expect(texture.errors).toBe(0);
  });
});
