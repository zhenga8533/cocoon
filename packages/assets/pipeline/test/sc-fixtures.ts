/**
 * Builds small, made-up `.sc` files in the real format, so the reader and renderer are tested
 * without any of Supercell's files. Textures use ASTC void-extent blocks (one solid colour each).
 */
import { zstdCompressSync } from "node:zlib";
import { Builder } from "flatbuffers";

/** A 4x4 ASTC block of one RGBA colour. */
export function voidExtent([r, g, b, a]: readonly number[]): Uint8Array {
  const block = new Uint8Array(16).fill(0xff);
  block[0] = 0xfc; // block mode 0x1fc: void extent, LDR
  block[1] = 0xfd; // bit 8 set, bit 9 (HDR) clear, reserved bits and extents all ones
  const view = new DataView(block.buffer);
  for (const [i, c] of [r, g, b, a].entries()) view.setUint16(8 + i * 2, (c ?? 0) * 257, true);
  return block;
}

/** A KTX1 container of 4x4 ASTC blocks, row by row. */
export function ktx(width: number, height: number, blocks: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(64 + 4 + blocks.length * 16);
  out.set([0xab, 0x4b, 0x54, 0x58, 0x20, 0x31, 0x31, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(out.buffer);
  view.setUint32(12, 0x04030201, true);
  view.setUint32(28, 0x93b0, true); // COMPRESSED_RGBA_ASTC_4x4_KHR
  view.setUint32(36, width, true);
  view.setUint32(40, height, true);
  view.setUint32(52, 1, true); // faces
  view.setUint32(56, 1, true); // mip levels
  view.setUint32(64, blocks.length * 16, true);
  for (const [i, block] of blocks.entries()) out.set(block, 68 + i * 16);
  return out;
}

export interface Vertex {
  x: number;
  y: number;
  u: number;
  v: number;
}

export interface Scene {
  strings: string[];
  shapes: { id: number; texture: number; vertices: Vertex[] }[];
  clips: {
    id: number;
    children: number[];
    names?: number[];
    blend?: number[];
    /** Elements of every frame in turn: [child, matrix, colour], 0xffff for none. */
    elements: [number, number, number][];
    /** Elements in each frame; by default one frame holding them all. */
    frames?: number[];
  }[];
  matrices: number[][];
  colors: number[][];
  masks: number[];
  /** Export name (index into strings) to object id. */
  exports: [number, number][];
  /** A KTX container, or the name of the `.sctx` file holding the texture. */
  texture: Uint8Array | string;
  textureSize: [number, number];
}

function built(build: (b: Builder) => number): Uint8Array {
  const b = new Builder(256);
  b.forceDefaults(true);
  b.finish(build(b));
  return b.asUint8Array().slice();
}

function scalars(b: Builder, values: number[], size: 1 | 2 | 4): number {
  b.startVector(size, values.length, size);
  for (const v of [...values].reverse()) {
    if (size === 1) b.addInt8(v);
    else if (size === 2) b.addInt16(v);
    else b.addInt32(v);
  }
  return b.endVector();
}

function offsets(b: Builder, values: number[]): number {
  b.startVector(4, values.length, 4);
  for (const v of [...values].reverse()) b.addOffset(v);
  return b.endVector();
}

const sized = (bytes: Uint8Array) => {
  const out = new Uint8Array(4 + bytes.length);
  new DataView(out.buffer).setUint32(0, bytes.length, true);
  out.set(bytes, 4);
  return out;
};

const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

export function buildSc(scene: Scene): Uint8Array {
  // Vertices and frame elements live in the data storage, referenced by offset.
  const vertexBytes: number[] = [];
  const shapeOffsets: number[] = [];
  for (const shape of scene.shapes) {
    shapeOffsets.push(vertexBytes.length / 12);
    for (const { x, y, u, v } of shape.vertices) {
      const record = new DataView(new ArrayBuffer(12));
      record.setFloat32(0, x, true);
      record.setFloat32(4, y, true);
      record.setUint16(8, Math.round(u * 0xffff), true);
      record.setUint16(10, Math.round(v * 0xffff), true);
      vertexBytes.push(...new Uint8Array(record.buffer));
    }
  }
  const elements = scene.clips.flatMap((clip) => clip.elements.flat());
  const elementOffsets: number[] = [];
  let elementAt = 0;
  for (const clip of scene.clips) {
    elementOffsets.push(elementAt);
    elementAt += clip.elements.length * 3;
  }

  const storage = built((b) => {
    const strings = offsets(
      b,
      scene.strings.map((s) => b.createString(s)),
    );
    const frameElements = scalars(b, elements, 2);
    const vertices = b.createByteVector(new Uint8Array(vertexBytes));
    b.startVector(24, scene.matrices.length, 4);
    for (const m of [...scene.matrices].reverse()) {
      b.prep(4, 24);
      for (const v of [...m].reverse()) b.writeFloat32(v);
    }
    const matrices = b.endVector();
    b.startVector(7, scene.colors.length, 1);
    for (const c of [...scene.colors].reverse()) for (const v of [...c].reverse()) b.addInt8(v);
    const colors = b.endVector();
    b.startObject(3);
    b.addFieldOffset(0, matrices, 0);
    b.addFieldOffset(1, colors, 0);
    const bank = b.endObject();
    const banks = offsets(b, [bank]);
    b.startObject(7);
    b.addFieldOffset(0, strings, 0);
    b.addFieldOffset(4, frameElements, 0);
    b.addFieldOffset(5, vertices, 0);
    b.addFieldOffset(6, banks, 0);
    return b.endObject();
  });

  const exportNames = built((b) => {
    const ids = scalars(
      b,
      scene.exports.map(([, id]) => id),
      2,
    );
    const names = scalars(
      b,
      scene.exports.map(([name]) => name),
      4,
    );
    b.startObject(2);
    b.addFieldOffset(0, ids, 0);
    b.addFieldOffset(1, names, 0);
    return b.endObject();
  });

  const textFields = built((b) => {
    b.startObject(1);
    return b.endObject();
  });

  const shapes = built((b) => {
    const tables = scene.shapes.map((shape, i) => {
      b.startVector(16, 1, 4);
      b.prep(4, 16);
      b.writeInt32(shapeOffsets[i] ?? 0);
      b.writeInt32(shape.vertices.length);
      b.writeInt32(shape.texture);
      b.writeInt32(0);
      const commands = b.endVector();
      b.startObject(2);
      b.addFieldInt16(0, shape.id, 0);
      b.addFieldOffset(1, commands, 0);
      return b.endObject();
    });
    const list = offsets(b, tables);
    b.startObject(1);
    b.addFieldOffset(0, list, 0);
    return b.endObject();
  });

  const clips = built((b) => {
    const tables = scene.clips.map((clip, i) => {
      const children = scalars(b, clip.children, 2);
      const names = scalars(b, clip.names ?? clip.children.map(() => 0), 4);
      const blend = scalars(b, clip.blend ?? clip.children.map(() => 0), 1);
      const counts = clip.frames ?? [clip.elements.length];
      b.startVector(8, counts.length, 4);
      for (const count of [...counts].reverse()) {
        b.addInt32(0); // label
        b.addInt32(count);
      }
      const frames = b.endVector();
      b.startObject(13);
      b.addFieldInt16(0, clip.id, 0);
      b.addFieldInt16(3, 1, 0);
      b.addFieldOffset(5, children, 0);
      b.addFieldOffset(6, names, 0);
      b.addFieldOffset(7, blend, 0);
      b.addFieldOffset(8, frames, 0);
      b.addFieldInt32(9, elementOffsets[i] ?? 0, 0);
      b.addFieldInt32(10, 0, 0);
      return b.endObject();
    });
    const list = offsets(b, tables);
    b.startObject(1);
    b.addFieldOffset(0, list, 0);
    return b.endObject();
  });

  const modifiers = built((b) => {
    b.startVector(4, scene.masks.length, 2);
    for (const id of [...scene.masks].reverse()) {
      b.prep(2, 4);
      b.pad(1);
      b.writeInt8(38);
      b.writeInt16(id);
    }
    const list = b.endVector();
    b.startObject(1);
    b.addFieldOffset(0, list, 0);
    return b.endObject();
  });

  const textures = built((b) => {
    const external = typeof scene.texture === "string";
    const data =
      typeof scene.texture === "string"
        ? b.createString(scene.texture)
        : b.createByteVector(scene.texture);
    b.startObject(6);
    b.addFieldInt8(0, external ? 0 : 8, 0); // KhronosTexture
    b.addFieldInt16(2, scene.textureSize[0], 0);
    b.addFieldInt16(3, scene.textureSize[1], 0);
    b.addFieldOffset(external ? 5 : 4, data, 0);
    const highres = b.endObject();
    b.startObject(2);
    b.addFieldOffset(1, highres, 0);
    const set = b.endObject();
    const list = offsets(b, [set]);
    b.startObject(1);
    b.addFieldOffset(0, list, 0);
    return b.endObject();
  });

  const storageChunk = sized(storage);
  const body = concat([
    storageChunk,
    ...[exportNames, textFields, shapes, clips, modifiers, textures].map(sized),
  ]);
  const compressed = new Uint8Array(zstdCompressSync(body));

  const header = built((b) => {
    b.startObject(13);
    b.addFieldInt32(8, storageChunk.length, 0); // resources_offset
    b.addFieldInt32(11, compressed.length, 0);
    b.addFieldInt32(12, 0, 0);
    return b.endObject();
  });

  const start = new Uint8Array(8);
  start.set([0x53, 0x43]);
  new DataView(start.buffer).setUint32(2, 6, true);
  return concat([start, sized(header), compressed]);
}

/**
 * An `.sctx` file holding `blocks` (4x4 ASTC, row by row), optionally zstd-compressed. The data
 * starts on a 16-byte boundary, as in the game's files; `mipTableSize` moves where that falls.
 */
export function sctx(
  width: number,
  height: number,
  blocks: Uint8Array[],
  compress = false,
  mipTableSize = 8,
) {
  const raw = concat(blocks);
  const header = built((b) => {
    b.startObject(8);
    b.addFieldInt32(1, 204, 0); // ASTC 4x4
    b.addFieldInt16(2, width, 0);
    b.addFieldInt16(3, height, 0);
    b.addFieldInt32(6, compress ? 1 : 0, 0);
    b.addFieldInt32(7, raw.length, 0);
    return b.endObject();
  });
  const mipTable = new Uint8Array(mipTableSize); // contents unused by the reader
  const head = concat([sized(header), sized(mipTable)]);
  return concat([
    head,
    new Uint8Array((16 - (head.length % 16)) % 16),
    compress ? new Uint8Array(zstdCompressSync(raw)) : raw,
  ]);
}
