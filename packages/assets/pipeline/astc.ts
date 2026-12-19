/**
 * ASTC decoder for 2D LDR textures, after the Khronos Data Format Specification (ASTC chapter).
 *
 * The game's textures are ASTC in KTX1 containers. Blocks this decoder cannot handle (HDR endpoint
 * modes, reserved encodings) come out as the spec's error colour, magenta, and are counted in
 * `AstcTexture.errors` so callers can refuse to publish a wrong image.
 */

const ERROR = [255, 0, 255, 255];

// Quantisation levels, by method index.
/** Number of values of each quantisation method, by method index. */
export const LEVELS = [
  2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128, 160, 192, 256,
];
// [trits, quints, bits] per method index.
const ISE: [number, number, number][] = LEVELS.map((n) => {
  if (n % 3 === 0 && isPow2(n / 3)) return [1, 0, Math.log2(n / 3)];
  if (n % 5 === 0 && isPow2(n / 5)) return [0, 1, Math.log2(n / 5)];
  return [0, 0, Math.log2(n)];
});

function isPow2(n: number) {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

export function iseBitCount(count: number, method: number): number {
  const [t, q, b] = ISE[method];
  return count * b + (t ? Math.ceil((8 * count) / 5) : 0) + (q ? Math.ceil((7 * count) / 3) : 0);
}

/** Read `n` bits (n <= 24) starting at bit `pos` of a 16-byte block, little-endian. */
function bits(block: Uint8Array, pos: number, n: number): number {
  let v = 0;
  for (let i = 0; i < n; i++) {
    const p = pos + i;
    if (p < 0 || p >= 128) continue;
    v |= ((block[p >> 3] >> (p & 7)) & 1) << i;
  }
  return v;
}

/** The five trits each 8-bit trit block encodes, by block value. */
export const TRITS: number[][] = [];
/** The three quints each 7-bit quint block encodes, by block value. */
export const QUINTS: number[][] = [];
{
  const b = (v: number, hi: number, lo = hi) => (v >> lo) & ((1 << (hi - lo + 1)) - 1);
  for (let T = 0; T < 256; T++) {
    let C: number;
    let t4: number;
    let t3: number;
    if (b(T, 4, 2) === 7) {
      C = (b(T, 7, 5) << 2) | b(T, 1, 0);
      t4 = 2;
      t3 = 2;
    } else {
      C = b(T, 4, 0);
      if (b(T, 6, 5) === 3) {
        t4 = 2;
        t3 = b(T, 7);
      } else {
        t4 = b(T, 7);
        t3 = b(T, 6, 5);
      }
    }
    let t2: number;
    let t1: number;
    let t0: number;
    if (b(C, 1, 0) === 3) {
      t2 = 2;
      t1 = b(C, 4);
      t0 = (b(C, 3) << 1) | (b(C, 2) & ~b(C, 3) & 1);
    } else if (b(C, 3, 2) === 3) {
      t2 = 2;
      t1 = 2;
      t0 = b(C, 1, 0);
    } else {
      t2 = b(C, 4);
      t1 = b(C, 3, 2);
      t0 = (b(C, 1) << 1) | (b(C, 0) & ~b(C, 1) & 1);
    }
    TRITS.push([t0, t1, t2, t3, t4]);
  }
  for (let Q = 0; Q < 128; Q++) {
    let q0: number;
    let q1: number;
    let q2: number;
    if (b(Q, 2, 1) === 3 && b(Q, 6, 5) === 0) {
      q2 = (b(Q, 0) << 2) | ((b(Q, 4) & ~b(Q, 0) & 1) << 1) | (b(Q, 3) & ~b(Q, 0) & 1);
      q1 = 4;
      q0 = 4;
    } else {
      let C: number;
      if (b(Q, 2, 1) === 3) {
        q2 = 4;
        C = (b(Q, 4, 3) << 3) | ((~b(Q, 6, 5) & 3) << 1) | b(Q, 0);
      } else {
        q2 = b(Q, 6, 5);
        C = b(Q, 4, 0);
      }
      if (b(C, 2, 0) === 5) {
        q1 = 4;
        q0 = b(C, 4, 3);
      } else {
        q1 = b(C, 4, 3);
        q0 = b(C, 2, 0);
      }
    }
    QUINTS.push([q0, q1, q2]);
  }
}

/**
 * Decode `count` integers of the given method from `block` starting at bit `start`.
 * Bits past `start + iseBitCount` are treated as zero.
 */
function decodeIse(
  block: Uint8Array,
  start: number,
  count: number,
  method: number,
): { v: number[]; m: number[]; d: number[] } {
  const [t, q, nb] = ISE[method];
  const end = start + iseBitCount(count, method);
  let pos = start;
  const read = (n: number) => {
    let v = 0;
    for (let i = 0; i < n; i++, pos++) if (pos < end) v |= bits(block, pos, 1) << i;
    return v;
  };
  const m: number[] = [];
  const d: number[] = [];
  if (t) {
    for (let g = 0; g < count; g += 5) {
      const ms: number[] = [];
      let T = 0;
      const tb = [2, 2, 1, 2, 1];
      let tp = 0;
      for (let k = 0; k < 5; k++) {
        ms.push(read(nb));
        T |= read(tb[k]) << tp;
        tp += tb[k];
      }
      const tr = TRITS[T];
      for (let k = 0; k < 5 && g + k < count; k++) {
        m.push(ms[k]);
        d.push(tr[k]);
      }
    }
  } else if (q) {
    for (let g = 0; g < count; g += 3) {
      const ms: number[] = [];
      let Q = 0;
      const qb = [3, 2, 2];
      let qp = 0;
      for (let k = 0; k < 3; k++) {
        ms.push(read(nb));
        Q |= read(qb[k]) << qp;
        qp += qb[k];
      }
      const qu = QUINTS[Q];
      for (let k = 0; k < 3 && g + k < count; k++) {
        m.push(ms[k]);
        d.push(qu[k]);
      }
    }
  } else {
    for (let k = 0; k < count; k++) {
      m.push(read(nb));
      d.push(0);
    }
  }
  const v = m.map((mm, i) => (d[i] << nb) | mm);
  return { v, m, d };
}

function replicate(v: number, from: number, to: number): number {
  if (from === 0) return 0;
  let out = 0;
  let have = 0;
  while (have < to) {
    const take = Math.min(from, to - have);
    out = (out << take) | (v >> (from - take));
    have += take;
  }
  return out;
}

/** A colour endpoint value (`d` trit or quint, `m` low bits) scaled to 0..255. */
export function unquantColor(method: number, m: number, d: number): number {
  const [t, q, nb] = ISE[method];
  if (!t && !q) return replicate(m, nb, 8);
  const bit = (i: number) => (m >> i) & 1;
  const A = bit(0) ? 0x1ff : 0;
  let B = 0;
  let C = 0;
  // letters: b=bit1, c=bit2, d=bit3, e=bit4, f=bit5
  const L = (s: string) => {
    let v = 0;
    for (const ch of s) v = (v << 1) | (ch === "0" ? 0 : bit(ch.charCodeAt(0) - 97));
    return v;
  };
  if (t) {
    switch (nb) {
      case 1:
        B = 0;
        C = 204;
        break;
      case 2:
        B = L("b000b0bb0");
        C = 93;
        break;
      case 3:
        B = L("cb000cbcb");
        C = 44;
        break;
      case 4:
        B = L("dcb000dcb");
        C = 22;
        break;
      case 5:
        B = L("edcb000ed");
        C = 11;
        break;
      case 6:
        B = L("fedcb000f");
        C = 5;
        break;
    }
  } else {
    switch (nb) {
      case 1:
        B = 0;
        C = 113;
        break;
      case 2:
        B = L("b0000bb00");
        C = 54;
        break;
      case 3:
        B = L("cb0000cbc");
        C = 26;
        break;
      case 4:
        B = L("dcb0000dc");
        C = 13;
        break;
      case 5:
        B = L("edcb0000e");
        C = 6;
        break;
    }
  }
  let T = d * C + B;
  T ^= A;
  return (A & 0x80) | (T >> 2);
}

/** A weight value (`d` trit or quint, `m` low bits) scaled to 0..64. */
export function unquantWeight(method: number, m: number, d: number): number {
  const [t, q, nb] = ISE[method];
  let r: number;
  if (!t && !q) {
    r = replicate(m, nb, 6);
  } else if (nb === 0) {
    return t ? [0, 32, 64][d] : [0, 16, 32, 48, 64][d];
  } else {
    const bit = (i: number) => (m >> i) & 1;
    const L = (s: string) => {
      let v = 0;
      for (const ch of s) v = (v << 1) | (ch === "0" ? 0 : bit(ch.charCodeAt(0) - 97));
      return v;
    };
    const A = bit(0) ? 0x7f : 0;
    let B = 0;
    let C = 0;
    if (t) {
      if (nb === 1) {
        B = 0;
        C = 50;
      } else if (nb === 2) {
        B = L("b000b0b");
        C = 23;
      } else {
        B = L("cb000cb");
        C = 11;
      }
    } else {
      if (nb === 1) {
        B = 0;
        C = 28;
      } else {
        B = L("b0000b0");
        C = 13;
      }
    }
    let T = d * C + B;
    T ^= A;
    r = (A & 0x20) | (T >> 2);
  }
  return r > 32 ? r + 1 : r;
}

function hash52(x: number): number {
  x >>>= 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0xeede0891) >>> 0;
  x ^= x >>> 5;
  x = (x + (x << 16)) >>> 0;
  x ^= x >>> 7;
  x ^= x >>> 3;
  x = (x ^ (x << 6)) >>> 0;
  x ^= x >>> 17;
  return x >>> 0;
}

/** Which partition texel (x, y) of a block belongs to, for a partition seed and count. */
export function partitionOf(
  seed: number,
  x: number,
  y: number,
  count: number,
  small: boolean,
): number {
  if (small) {
    x <<= 1;
    y <<= 1;
  }
  const z = 0;
  seed += (count - 1) * 1024;
  const r = hash52(seed);
  const s = [
    r & 0xf,
    (r >>> 4) & 0xf,
    (r >>> 8) & 0xf,
    (r >>> 12) & 0xf,
    (r >>> 16) & 0xf,
    (r >>> 20) & 0xf,
    (r >>> 24) & 0xf,
    (r >>> 28) & 0xf,
    (r >>> 18) & 0xf,
    (r >>> 22) & 0xf,
    (r >>> 26) & 0xf,
    ((r >>> 30) | (r << 2)) & 0xf,
  ].map((v) => v * v);
  let sh1: number;
  let sh2: number;
  if (seed & 1) {
    sh1 = seed & 2 ? 4 : 5;
    sh2 = count === 3 ? 6 : 5;
  } else {
    sh1 = count === 3 ? 6 : 5;
    sh2 = seed & 2 ? 4 : 5;
  }
  const sh3 = seed & 0x10 ? sh1 : sh2;
  const sh = [sh1, sh2, sh1, sh2, sh1, sh2, sh1, sh2, sh3, sh3, sh3, sh3];
  const k = s.map((v, i) => v >> sh[i]);
  const a = (k[0] * x + k[1] * y + k[10] * z + (r >>> 14)) & 0x3f;
  const b = (k[2] * x + k[3] * y + k[11] * z + (r >>> 10)) & 0x3f;
  let c = (k[4] * x + k[5] * y + k[8] * z + (r >>> 6)) & 0x3f;
  let d = (k[6] * x + k[7] * y + k[9] * z + (r >>> 2)) & 0x3f;
  if (count < 4) d = 0;
  if (count < 3) c = 0;
  if (a >= b && a >= c && a >= d) return 0;
  if (b >= c && b >= d) return 1;
  if (c >= d) return 2;
  return 3;
}

function blockMode(mode: number): { xw: number; yw: number; dual: boolean; quant: number } | null {
  let base = (mode >> 4) & 1;
  let H = (mode >> 9) & 1;
  let D = (mode >> 10) & 1;
  const A = (mode >> 5) & 3;
  let xw = 0;
  let yw = 0;
  if ((mode & 3) !== 0) {
    base |= (mode & 3) << 1;
    let B = (mode >> 7) & 3;
    switch ((mode >> 2) & 3) {
      case 0:
        xw = B + 4;
        yw = A + 2;
        break;
      case 1:
        xw = B + 8;
        yw = A + 2;
        break;
      case 2:
        xw = A + 2;
        yw = B + 8;
        break;
      default:
        B &= 1;
        if (mode & 0x100) {
          xw = B + 2;
          yw = A + 2;
        } else {
          xw = A + 2;
          yw = B + 6;
        }
    }
  } else {
    base |= ((mode >> 2) & 3) << 1;
    if (((mode >> 2) & 3) === 0) return null;
    const B = (mode >> 9) & 3;
    switch ((mode >> 7) & 3) {
      case 0:
        xw = 12;
        yw = A + 2;
        break;
      case 1:
        xw = A + 2;
        yw = 12;
        break;
      case 2:
        xw = A + 6;
        yw = B + 6;
        D = 0;
        H = 0;
        break;
      default:
        if (((mode >> 5) & 3) === 0) {
          xw = 6;
          yw = 10;
        } else if (((mode >> 5) & 3) === 1) {
          xw = 10;
          yw = 6;
        } else return null;
    }
  }
  return { xw, yw, dual: D === 1, quant: base - 2 + 6 * H };
}

const clamp = (v: number) => Math.max(0, Math.min(v, 255));

function bitTransferSigned(a: number, b: number): [number, number] {
  b >>= 1;
  b |= a & 0x80;
  a >>= 1;
  a &= 0x3f;
  if (a & 0x20) a -= 0x40;
  return [a, b];
}

function blueContract(r: number, g: number, b: number, a: number): number[] {
  return [(r + b) >> 1, (g + b) >> 1, b, a];
}

function endpoints(cem: number, v: number[]): [number[], number[]] | null {
  switch (cem) {
    case 0:
      return [
        [v[0], v[0], v[0], 255],
        [v[1], v[1], v[1], 255],
      ];
    case 1: {
      const l0 = (v[0] >> 2) | (v[1] & 0xc0);
      const l1 = Math.min(l0 + (v[1] & 0x3f), 255);
      return [
        [l0, l0, l0, 255],
        [l1, l1, l1, 255],
      ];
    }
    case 4:
      return [
        [v[0], v[0], v[0], v[2]],
        [v[1], v[1], v[1], v[3]],
      ];
    case 5: {
      const [a1, b0] = bitTransferSigned(v[1], v[0]);
      const [a3, b2] = bitTransferSigned(v[3], v[2]);
      const l = clamp(b0 + a1);
      return [
        [b0, b0, b0, b2],
        [l, l, l, clamp(b2 + a3)],
      ];
    }
    case 6:
      return [
        [(v[0] * v[3]) >> 8, (v[1] * v[3]) >> 8, (v[2] * v[3]) >> 8, 255],
        [v[0], v[1], v[2], 255],
      ];
    case 8:
    case 12: {
      const a0 = cem === 12 ? v[6] : 255;
      const a1 = cem === 12 ? v[7] : 255;
      if (v[1] + v[3] + v[5] >= v[0] + v[2] + v[4])
        return [
          [v[0], v[2], v[4], a0],
          [v[1], v[3], v[5], a1],
        ];
      return [blueContract(v[1], v[3], v[5], a1), blueContract(v[0], v[2], v[4], a0)];
    }
    case 9:
    case 13: {
      const [a1, b0] = bitTransferSigned(v[1], v[0]);
      const [a3, b2] = bitTransferSigned(v[3], v[2]);
      const [a5, b4] = bitTransferSigned(v[5], v[4]);
      let a7 = 0;
      let b6 = 255;
      if (cem === 13) [a7, b6] = bitTransferSigned(v[7], v[6]);
      const base = [b0, b2, b4, b6];
      const off = [b0 + a1, b2 + a3, b4 + a5, cem === 13 ? b6 + a7 : 255].map(clamp);
      if (a1 + a3 + a5 >= 0) return [base, off];
      return [
        blueContract(off[0], off[1], off[2], off[3]),
        blueContract(base[0], base[1], base[2], base[3]),
      ];
    }
    case 10:
      return [
        [(v[0] * v[3]) >> 8, (v[1] * v[3]) >> 8, (v[2] * v[3]) >> 8, v[4]],
        [v[0], v[1], v[2], v[5]],
      ];
    default:
      return null; // HDR
  }
}

/**
 * Decode one 16-byte block into `out` (bw * bh RGBA8 texels, row-major). Returns false, with `out`
 * set to the error colour, if the block is invalid or unsupported.
 */
export function decodeBlock(block: Uint8Array, bw: number, bh: number, out: Uint8Array): boolean {
  const fill = (c: number[]) => {
    for (let i = 0; i < bw * bh; i++) out.set(c, i * 4);
    return c !== ERROR;
  };
  const mode = bits(block, 0, 11);
  if ((mode & 0x1ff) === 0x1fc) {
    if (mode & 0x200) return fill(ERROR); // HDR void extent
    const c = [0, 1, 2, 3].map((i) => bits(block, 64 + 16 * i, 16) >> 8);
    return fill(c);
  }
  const bm = blockMode(mode);
  if (!bm) return fill(ERROR);
  const { xw, yw, dual, quant } = bm;
  if (xw > bw || yw > bh) return fill(ERROR);
  const weightCount = xw * yw * (dual ? 2 : 1);
  if (weightCount > 64) return fill(ERROR);
  const weightBits = iseBitCount(weightCount, quant);
  if (weightBits < 24 || weightBits > 96) return fill(ERROR);

  const parts = bits(block, 11, 2) + 1;
  if (dual && parts === 4) return fill(ERROR);

  // Weights are stored bit-reversed from the top of the block.
  const rev = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    let b = block[15 - i];
    b = ((b & 0xf0) >> 4) | ((b & 0x0f) << 4);
    b = ((b & 0xcc) >> 2) | ((b & 0x33) << 2);
    b = ((b & 0xaa) >> 1) | ((b & 0x55) << 1);
    rev[i] = b;
  }
  const w = decodeIse(rev, 0, weightCount, quant);
  const weights = w.m.map((m, i) => unquantWeight(quant, m, w.d[i]));

  let belowWeights = 128 - weightBits;
  const cems: number[] = [];
  let extra = 0;
  let seed = 0;
  if (parts === 1) {
    cems.push(bits(block, 13, 4));
  } else {
    seed = bits(block, 13, 10);
    const hiSize = 3 * parts - 4;
    const low = bits(block, 23, 6);
    if ((low & 3) === 0) {
      for (let i = 0; i < parts; i++) cems.push((low >> 2) & 0xf);
    } else {
      extra = hiSize;
      belowWeights -= hiSize;
      const enc = low | (bits(block, belowWeights, hiSize) << 6);
      const base = (enc & 3) - 1;
      let bp = 2;
      for (let i = 0; i < parts; i++) cems.push((((enc >> bp++) & 1) + base) << 2);
      for (let i = 0; i < parts; i++) {
        cems[i] |= (enc >> bp) & 3;
        bp += 2;
      }
    }
  }
  const intCount = cems.reduce((a, c) => a + ((c >> 2) + 1) * 2, 0);
  if (intCount > 18) return fill(ERROR);
  let colorBits = (parts === 1 ? 111 : 99) - weightBits - extra;
  if (dual) colorBits -= 2;
  if (colorBits < 0) colorBits = 0;
  let cq = -1;
  for (let q = LEVELS.length - 1; q >= 0; q--) {
    if (iseBitCount(intCount, q) <= colorBits) {
      cq = q;
      break;
    }
  }
  if (cq < 4) return fill(ERROR); // below QUANT_6
  const cv = decodeIse(block, parts === 1 ? 17 : 29, intCount, cq);
  const colors = cv.m.map((m, i) => unquantColor(cq, m, cv.d[i]));
  const plane2 = dual ? bits(block, belowWeights - 2, 2) : -1;

  const eps: [number[], number[]][] = [];
  let ci = 0;
  for (const cem of cems) {
    const n = ((cem >> 2) + 1) * 2;
    const e = endpoints(cem, colors.slice(ci, ci + n));
    ci += n;
    if (!e) return fill(ERROR);
    eps.push(e);
  }

  // Weight infill
  const ds = Math.floor((1024 + Math.floor(bw / 2)) / (bw - 1));
  const dt = Math.floor((1024 + Math.floor(bh / 2)) / (bh - 1));
  const planes = dual ? 2 : 1;
  const W = (i: number, p: number) => weights[i * planes + p] ?? 0;
  const small = bw * bh < 31;
  for (let t = 0; t < bh; t++) {
    for (let s = 0; s < bw; s++) {
      const gs = (ds * s * (xw - 1) + 32) >> 6;
      const gt = (dt * t * (yw - 1) + 32) >> 6;
      const js = gs >> 4;
      const fs = gs & 0xf;
      const jt = gt >> 4;
      const ft = gt & 0xf;
      const v0 = js + jt * xw;
      const w11 = (fs * ft + 8) >> 4;
      const w10 = ft - w11;
      const w01 = fs - w11;
      const w00 = 16 - fs - ft + w11;
      const tw = [0, 0];
      for (let p = 0; p < planes; p++) {
        tw[p] =
          (W(v0, p) * w00 +
            W(v0 + 1, p) * w01 +
            W(v0 + xw, p) * w10 +
            W(v0 + xw + 1, p) * w11 +
            8) >>
          4;
      }
      const part = parts === 1 ? 0 : partitionOf(seed, s, t, parts, small);
      const [e0, e1] = eps[part];
      const o = (t * bw + s) * 4;
      for (let c = 0; c < 4; c++) {
        const wt = c === plane2 ? tw[1] : tw[0];
        const c0 = e0[c] * 257;
        const c1 = e1[c] * 257;
        out[o + c] = ((c0 * (64 - wt) + c1 * wt + 32) >> 6) >> 8;
      }
    }
  }
  return true;
}

/** A lazily decoded ASTC texture: 16-byte blocks of `bw`×`bh` texels, row by row. */
export class AstcTexture {
  readonly width: number;
  readonly height: number;
  readonly bw: number;
  readonly bh: number;
  private readonly data: Uint8Array;
  private readonly cache = new Map<number, Uint8Array>();
  private readonly blocksX: number;
  /** Blocks decoded so far that were invalid or unsupported. */
  errors = 0;

  constructor(data: Uint8Array, width: number, height: number, bw: number, bh: number) {
    this.width = width;
    this.height = height;
    this.bw = bw;
    this.bh = bh;
    this.blocksX = Math.ceil(width / bw);
    const needed = this.blocksX * Math.ceil(height / bh) * 16;
    if (data.length < needed)
      throw new Error(`ASTC data has ${data.length} bytes, needs ${needed}`);
    this.data = data;
  }

  /** The texture in a KTX1 container, as `.sc` files store it inline. */
  static fromKtx(ktx: Uint8Array): AstcTexture {
    const v = new DataView(ktx.buffer, ktx.byteOffset, ktx.byteLength);
    const id = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x31, 0x31, 0xbb];
    if (!id.every((b, i) => ktx[i] === b)) throw new Error("not KTX1");
    const fmt = v.getUint32(28, true);
    const sizes: Record<number, [number, number]> = {
      37808: [4, 4],
      37809: [5, 4],
      37810: [5, 5],
      37811: [6, 5],
      37812: [6, 6],
      37813: [8, 5],
      37814: [8, 6],
      37815: [8, 8],
    };
    const bs = sizes[fmt] ?? sizes[fmt - 0x20];
    if (!bs) throw new Error(`unsupported KTX format 0x${fmt.toString(16)}`);
    const kv = v.getUint32(60, true);
    const at = 64 + kv;
    const size = v.getUint32(at, true);
    const data = ktx.subarray(at + 4, at + 4 + size);
    return new AstcTexture(data, v.getUint32(36, true), v.getUint32(40, true), bs[0], bs[1]);
  }

  private block(bx: number, by: number): Uint8Array {
    const i = by * this.blocksX + bx;
    let px = this.cache.get(i);
    if (!px) {
      px = new Uint8Array(this.bw * this.bh * 4);
      if (!decodeBlock(this.data.subarray(i * 16, i * 16 + 16), this.bw, this.bh, px))
        this.errors++;
      this.cache.set(i, px);
    }
    return px;
  }

  /** RGBA of the texel at integer coords (clamped). */
  texel(x: number, y: number, out: { [i: number]: number }, o = 0): void {
    x = x < 0 ? 0 : x >= this.width ? this.width - 1 : x;
    y = y < 0 ? 0 : y >= this.height ? this.height - 1 : y;
    const px = this.block((x / this.bw) | 0, (y / this.bh) | 0);
    const p = ((y % this.bh) * this.bw + (x % this.bw)) * 4;
    out[o] = px[p];
    out[o + 1] = px[p + 1];
    out[o + 2] = px[p + 2];
    out[o + 3] = px[p + 3];
  }
}
