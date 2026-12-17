import { zstdDecompressSync } from "node:zlib";
import { decompress as lzmaDecompress } from "lzma1";

const SIGNATURE_HEADER = "Sig:";
const LZHAM_HEADER = "SCLZ";
/** `Sig:` followed by a 64-byte signature. */
const SIGNATURE_LENGTH = 4 + 64;
const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];
/** LZMA properties byte for the usual lc=3, lp=0, pb=2. */
const LZMA_PROPERTIES = 0x5d;
const LZMA_PROPERTIES_LENGTH = 5;

export class UnsupportedCompressionError extends Error {
  readonly magic: string;

  constructor(magic: string) {
    super(
      `Unsupported compression (first bytes ${magic}). Supercell has also used LZHAM; add a decoder in pipeline/decode.ts.`,
    );
    this.magic = magic;
    this.name = "UnsupportedCompressionError";
  }
}

const startsWith = (bytes: Uint8Array, prefix: readonly number[]) =>
  prefix.every((byte, i) => bytes[i] === byte);

const ascii = (bytes: Uint8Array, length: number) =>
  String.fromCharCode(...bytes.subarray(0, length));

/**
 * Supercell's LZMA files are `.lzma` ("LZMA alone") with a 4-byte uncompressed size where the
 * format has 8 bytes. Widen the size field, then decode normally.
 */
function decodeSupercellLzma(bytes: Uint8Array): Uint8Array {
  const sizeEnd = LZMA_PROPERTIES_LENGTH + 4;
  const standard = new Uint8Array(bytes.length + 4);
  standard.set(bytes.subarray(0, sizeEnd));
  standard.set(bytes.subarray(sizeEnd), sizeEnd + 4);
  return lzmaDecompress(standard);
}

/**
 * Turns a downloaded data file into CSV text. Files may be signed (`Sig:` header) and compressed
 * with LZMA (Supercell's variant) or zstd, or be plain CSV.
 */
export function decodeDataFile(input: Uint8Array): string {
  let bytes = input;
  if (ascii(bytes, 4) === SIGNATURE_HEADER) bytes = bytes.subarray(SIGNATURE_LENGTH);

  if (ascii(bytes, 4) === LZHAM_HEADER) {
    throw new UnsupportedCompressionError(LZHAM_HEADER);
  }
  if (startsWith(bytes, ZSTD_MAGIC)) {
    bytes = new Uint8Array(zstdDecompressSync(bytes));
  } else if (bytes[0] === LZMA_PROPERTIES) {
    bytes = decodeSupercellLzma(bytes);
  } else if (bytes[0] !== 0x22 /* " */ && !/^[\w\uFEFF]/.test(ascii(bytes, 1))) {
    const magic = [...bytes.subarray(0, 4)].map((b) => b.toString(16).padStart(2, "0")).join(" ");
    throw new UnsupportedCompressionError(magic);
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
