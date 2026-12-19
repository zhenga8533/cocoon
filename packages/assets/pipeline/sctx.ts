/**
 * Reader for Supercell's `.sctx` texture files, which newer `.sc` files point to instead of
 * holding their textures inline.
 *
 * Layout, after sc-workshop/SupercellTexture (MIT): a u32-sized FlatBuffers header (pixel type,
 * width, height, flags...), a u32-sized mip map table, then, from the next 16-byte boundary,
 * the texture data: ASTC blocks, the full-size level first, zstd-compressed when flag 1 is set or
 * the data starts with zstd's magic number. Only ASTC is read.
 */
import { zstdDecompressSync } from "node:zlib";
import { AstcTexture } from "./astc.ts";
import { Table } from "./flatbuffers.ts";
import { ScFormatError } from "./sc.ts";

/** ASTC block size per pixel type; the sRGB variants (186-200) share the linear ones' sizes. */
const BLOCK_SIZES = new Map<number, readonly [number, number]>();
for (const [i, size] of (
  [
    [4, 4],
    [5, 4],
    [5, 5],
    [6, 5],
    [6, 6],
  ] as const
).entries()) {
  BLOCK_SIZES.set(204 + i, size);
  BLOCK_SIZES.set(186 + i, size);
}
for (const [i, size] of (
  [
    [8, 5],
    [8, 6],
    [8, 8],
    [10, 5],
    [10, 6],
    [10, 8],
    [10, 10],
    [12, 10],
    [12, 12],
  ] as const
).entries()) {
  BLOCK_SIZES.set(210 + i, size);
  BLOCK_SIZES.set(192 + i, size);
}

const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];
const USE_COMPRESSION = 1;

export function readSctx(file: Uint8Array): AstcTexture {
  if (file.length < 8) throw new ScFormatError("not an .sctx file");
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const headerSize = view.getUint32(0, true);
  const header = Table.root(view, 4);
  const pixelType = header.u32(1);
  const block = BLOCK_SIZES.get(pixelType);
  if (!block) throw new ScFormatError(`.sctx pixel type ${pixelType} is not ASTC`);

  const mipTableAt = 4 + headerSize;
  // The data starts on the next 16-byte boundary after the mip map table.
  const dataAt = Math.ceil((mipTableAt + 4 + view.getUint32(mipTableAt, true)) / 16) * 16;
  let data = file.subarray(dataAt);
  const compressed = ZSTD_MAGIC.every((b, i) => data[i] === b);
  if (header.u32(6) & USE_COMPRESSION || compressed)
    data = new Uint8Array(zstdDecompressSync(data));
  return new AstcTexture(data, header.u16(2), header.u16(3), block[0], block[1]);
}
