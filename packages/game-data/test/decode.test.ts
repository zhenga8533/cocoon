import { zstdCompressSync } from "node:zlib";
import { compress as lzmaCompress } from "lzma1";
import { describe, expect, it } from "vitest";
import { decodeDataFile, UnsupportedCompressionError } from "../pipeline/decode.ts";

const csv = '"Name","TID"\n"String","String"\n"Cannon","TID_CANNON"\n';
const bytes = (text: string) => new TextEncoder().encode(text);

describe("decodeDataFile", () => {
  it("passes plain CSV through", () => {
    expect(decodeDataFile(bytes(csv))).toBe(csv);
  });

  it("decompresses zstd, with or without a signature header", () => {
    const compressed = new Uint8Array(zstdCompressSync(bytes(csv)));
    expect(decodeDataFile(compressed)).toBe(csv);

    const signed = new Uint8Array(68 + compressed.length);
    signed.set(bytes("Sig:"));
    signed.set(compressed, 68);
    expect(decodeDataFile(signed)).toBe(csv);
  });

  it("decompresses Supercell's LZMA, which has a 4-byte size field", () => {
    const standard = lzmaCompress(bytes(csv));
    // Standard .lzma: 5 property bytes, 8-byte size, data. Supercell drops the size's top 4 bytes.
    const supercell = new Uint8Array([...standard.subarray(0, 9), ...standard.subarray(13)]);
    expect(decodeDataFile(supercell)).toBe(csv);
  });

  it("names unsupported compression", () => {
    const lzham = new Uint8Array([...bytes("SCLZ"), 0x12, 0, 0, 0, 0]);
    expect(() => decodeDataFile(lzham)).toThrow(UnsupportedCompressionError);
  });
});
