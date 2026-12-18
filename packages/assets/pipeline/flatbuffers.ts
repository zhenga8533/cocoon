/**
 * Just enough of a FlatBuffers reader for the `.sc` format: tables, scalars, strings and vectors,
 * read by field index. Schemas: sc-workshop/SupercellFlash (MIT), `supercell-flash/sc2_schemas`.
 */
export class Table {
  readonly view: DataView;
  readonly pos: number;

  constructor(view: DataView, pos: number) {
    this.view = view;
    this.pos = pos;
  }

  /** The root table of a buffer that starts at byte `at` (a uoffset to the root). */
  static root(view: DataView, at: number): Table {
    return new Table(view, at + view.getUint32(at, true));
  }

  /** Absolute position of field `i`, or 0 if it is absent. */
  private field(i: number): number {
    const vtable = this.pos - this.view.getInt32(this.pos, true);
    const entry = 4 + 2 * i;
    if (entry >= this.view.getUint16(vtable, true)) return 0;
    const offset = this.view.getUint16(vtable + entry, true);
    return offset ? this.pos + offset : 0;
  }

  has(i: number): boolean {
    return this.field(i) !== 0;
  }

  u8(i: number, fallback = 0): number {
    const p = this.field(i);
    return p ? this.view.getUint8(p) : fallback;
  }

  u16(i: number, fallback = 0): number {
    const p = this.field(i);
    return p ? this.view.getUint16(p, true) : fallback;
  }

  u32(i: number, fallback = 0): number {
    const p = this.field(i);
    return p ? this.view.getUint32(p, true) : fallback;
  }

  private target(i: number): number {
    const p = this.field(i);
    return p ? p + this.view.getUint32(p, true) : 0;
  }

  table(i: number): Table | null {
    const p = this.target(i);
    return p ? new Table(this.view, p) : null;
  }

  /** A vector's length and the position of its first element. */
  vector(i: number): { length: number; at: number } | null {
    const p = this.target(i);
    return p ? { length: this.view.getUint32(p, true), at: p + 4 } : null;
  }

  tables(i: number): Table[] {
    const v = this.vector(i);
    if (!v) return [];
    return Array.from({ length: v.length }, (_, k) => Table.root(this.view, v.at + 4 * k));
  }

  bytes(i: number): Uint8Array | null {
    const v = this.vector(i);
    if (!v) return null;
    return new Uint8Array(this.view.buffer, this.view.byteOffset + v.at, v.length);
  }

  string(i: number): string | null {
    const bytes = this.bytes(i);
    return bytes ? decoder.decode(bytes) : null;
  }

  strings(i: number): string[] {
    const v = this.vector(i);
    if (!v) return [];
    return Array.from({ length: v.length }, (_, k) => {
      const at = v.at + 4 * k;
      const s = at + this.view.getUint32(at, true);
      const n = this.view.getUint32(s, true);
      return decoder.decode(new Uint8Array(this.view.buffer, this.view.byteOffset + s + 4, n));
    });
  }
}

const decoder = new TextDecoder();
