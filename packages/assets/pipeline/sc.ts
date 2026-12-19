/**
 * Reader for Supercell's `.sc` v6 asset files (the game's Flash-like UI and sprite bundles).
 *
 * Layout, after sc-workshop/SupercellFlash (MIT):
 * - `"SC"`, u32 version (6), u16 0, then a u32-sized FlatBuffers `Header`.
 * - A zstd body: a u32-sized `DataStorage` (strings, vertices, frame elements, matrix banks), then
 *   at `Header.resources_offset` six u32-sized chunks in order: export names, text fields, shapes,
 *   movie clips, movie clip modifiers and textures.
 *
 * Only what icon rendering needs is read. Textures are either inline KTX containers or, in newer
 * files, the name of a separate `.sctx` file (see `sctx.ts`). Files with external matrix banks fail
 * loudly rather than render wrongly.
 */
import { zstdDecompressSync } from "node:zlib";
import { Table } from "./flatbuffers.ts";

export class ScFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScFormatError";
  }
}

/** One textured triangle strip. `xy` and `uv` hold `count` pairs; uv is 0..1. */
export interface DrawCommand {
  texture: number;
  count: number;
  xy: Float32Array;
  uv: Float32Array;
}

export interface MovieClip {
  id: number;
  bank: number;
  children: number[];
  /** Instance name per child, or "" when unnamed. */
  names: string[];
  /** Blend mode per child; 0 is normal. */
  blend: number[];
  /** Number of elements in each frame. */
  frames: number[];
  /** `[child index, matrix index, colour index]` triplets for all frames; 0xffff means none. */
  elements: Uint16Array;
}

export interface MatrixBank {
  /** Six floats per matrix: a, b, c, d, tx, ty (x' = a x + c y + tx, y' = b x + d y + ty). */
  matrices: Float32Array;
  /** Seven bytes per colour transform: r, g, b and alpha multipliers, then r, g, b offsets. */
  colors: Uint8Array;
}

export interface Texture {
  width: number;
  height: number;
  /** A KTX1 container, when the texture is inside the `.sc` file. */
  ktx?: Uint8Array;
  /** Otherwise the `.sctx` file holding it, next to the `.sc` file, e.g. `buildings_0.sctx`. */
  external?: string;
}

export interface ScFile {
  exports: Map<string, number>;
  shapes: Map<number, DrawCommand[]>;
  clips: Map<number, MovieClip>;
  banks: MatrixBank[];
  /** Ids of mask modifiers (masks are not drawn). Any other id that is no shape or clip is text. */
  masks: Set<number>;
  textures: Texture[];
}

const PRECISION: Record<number, number> = { 2: 20, 3: 1024 };
const KHRONOS_TEXTURE = 8;

export function readSc(file: Uint8Array): ScFile {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (file[0] !== 0x53 || file[1] !== 0x43) throw new ScFormatError("not an .sc file");
  const version = view.getUint32(2, true);
  if (version !== 6) throw new ScFormatError(`unsupported .sc version ${version}`);

  const headerSize = view.getUint32(8, true);
  const header = Table.root(view, 12);
  const translationPrecision = PRECISION[header.u32(0)] ?? 1;
  const scalePrecision = PRECISION[header.u32(1)] ?? 1;
  const resourcesOffset = header.u32(8);
  const compressedSize = header.u32(11);
  if (header.u32(12)) throw new ScFormatError("external matrix banks are not supported");

  const start = 12 + headerSize;
  const body = new Uint8Array(
    zstdDecompressSync(file.subarray(start, compressedSize ? start + compressedSize : file.length)),
  );
  const b = new DataView(body.buffer, body.byteOffset, body.byteLength);

  const storage = Table.root(b, 4);
  const strings = storage.strings(0);
  const vertices = storage.bytes(5) ?? new Uint8Array(0);
  const vertexView = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength);
  const elementsVector = storage.vector(4);
  const frameElements = elementsVector
    ? new Uint16Array(
        body.slice(elementsVector.at, elementsVector.at + elementsVector.length * 2).buffer,
      )
    : new Uint16Array(0);

  const banks = storage.tables(6).map((bank): MatrixBank => {
    const full = bank.vector(0);
    const half = bank.vector(2);
    const colors = bank.vector(1);
    let matrices = new Float32Array(0);
    if (full) {
      matrices = new Float32Array(full.length * 6);
      for (let i = 0; i < matrices.length; i++) matrices[i] = b.getFloat32(full.at + i * 4, true);
    } else if (half) {
      matrices = new Float32Array(half.length * 6);
      for (let i = 0; i < matrices.length; i++) {
        matrices[i] =
          b.getInt16(half.at + i * 2, true) / (i % 6 < 4 ? scalePrecision : translationPrecision);
      }
    }
    return {
      matrices,
      colors: colors ? body.slice(colors.at, colors.at + colors.length * 7) : new Uint8Array(0),
    };
  });

  let cursor = resourcesOffset;
  const chunk = () => {
    const size = b.getUint32(cursor, true);
    const table = Table.root(b, cursor + 4);
    cursor += 4 + size;
    return table;
  };

  const exportsTable = chunk();
  const ids = exportsTable.vector(0);
  const names = exportsTable.vector(1);
  const exports = new Map<string, number>();
  for (let i = 0; ids && names && i < ids.length; i++) {
    const name = strings[b.getUint32(names.at + i * 4, true)];
    if (name) exports.set(name, b.getUint16(ids.at + i * 2, true));
  }

  chunk(); // text fields

  const shapes = new Map<number, DrawCommand[]>();
  for (const shape of chunk().tables(0)) {
    const list = shape.vector(1);
    const commands: DrawCommand[] = [];
    for (let c = 0; list && c < list.length; c++) {
      const at = list.at + c * 16;
      const texture = b.getUint32(at + 4, true);
      const count = b.getUint32(at + 8, true);
      const offset = b.getUint32(at + 12, true);
      const xy = new Float32Array(count * 2);
      const uv = new Float32Array(count * 2);
      for (let k = 0; k < count; k++) {
        const v = (offset + k) * 12;
        xy[k * 2] = vertexView.getFloat32(v, true);
        xy[k * 2 + 1] = vertexView.getFloat32(v + 4, true);
        uv[k * 2] = vertexView.getUint16(v + 8, true) / 0xffff;
        uv[k * 2 + 1] = vertexView.getUint16(v + 10, true) / 0xffff;
      }
      commands.push({ texture, count, xy, uv });
    }
    shapes.set(shape.u16(0), commands);
  }

  const clips = new Map<number, MovieClip>();
  for (const clip of chunk().tables(0)) {
    const id = clip.u16(0);
    const childIds = clip.vector(5);
    const nameRefs = clip.vector(6);
    const blending = clip.vector(7);
    const frameList = clip.vector(8);
    const children = Array.from({ length: childIds?.length ?? 0 }, (_, i) =>
      b.getUint16((childIds?.at ?? 0) + i * 2, true),
    );
    const names = children.map((_, i) =>
      nameRefs && i < nameRefs.length
        ? (strings[b.getUint32(nameRefs.at + i * 4, true)] ?? "")
        : "",
    );
    const blend = children.map((_, i) =>
      blending && i < blending.length ? b.getUint8(blending.at + i) : 0,
    );
    const frames = Array.from({ length: frameList?.length ?? 0 }, (_, i) =>
      b.getUint32((frameList?.at ?? 0) + i * 8, true),
    );
    if (!clip.has(9)) {
      throw new ScFormatError(`movie clip ${id}: compressed frame elements are not supported`);
    }
    const offset = clip.u32(9);
    const total = frames.reduce((sum, n) => sum + n, 0);
    clips.set(id, {
      id,
      bank: clip.u32(10),
      children,
      names,
      blend,
      frames,
      elements: frameElements.subarray(offset, offset + total * 3),
    });
  }

  const modifiers = chunk().vector(0);
  const masks = new Set<number>();
  for (let i = 0; modifiers && i < modifiers.length; i++) {
    masks.add(b.getUint16(modifiers.at + i * 4, true));
  }

  const textures = chunk()
    .tables(0)
    .map((set, i): Texture => {
      const data = set.table(1);
      if (!data) throw new ScFormatError(`texture ${i}: no high resolution texture`);
      const size = { width: data.u16(2), height: data.u16(3) };
      const ktx = data.bytes(4);
      if (!ktx) {
        const external = data.string(5);
        if (!external || !/^[A-Za-z0-9_]+\.sctx$/.test(external)) {
          throw new ScFormatError(`texture ${i}: no data and no readable external file name`);
        }
        return { ...size, external };
      }
      if (!(data.u8(0) & KHRONOS_TEXTURE)) {
        throw new ScFormatError(`texture ${i}: only KTX textures are supported`);
      }
      return { ...size, ktx };
    });

  return { exports, shapes, clips, banks, masks, textures };
}
