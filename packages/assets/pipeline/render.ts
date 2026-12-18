/**
 * Renders the first frame of an exported movie clip from an `.sc` file to RGBA pixels.
 *
 * Shapes are textured triangle strips; clips place children with an affine matrix and a colour
 * transform. What the game fills in or toggles at run time is left out: text fields, and children
 * with an instance name (`bounds`, `alt_mode`, `hero_health_bar`...), since names are how the
 * game's code finds them; the art itself is unnamed. Blend modes normal, screen and add are
 * drawn; masks and other blend modes are not supported and are reported (masks skipped, other
 * modes drawn as normal).
 */
import { AstcTexture } from "./astc.ts";
import type { ScFile } from "./sc.ts";

type Matrix = readonly [number, number, number, number, number, number];
interface ColorTransform {
  mul: readonly [number, number, number, number];
  add: readonly [number, number, number];
}

/** Blend modes, as numbered in `.sc` files (after Flash's). */
const BLEND = { normal: 0, screen: 4, add: 8 } as const;
const SUPPORTED_BLENDS = new Set<number>(Object.values(BLEND));

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const NO_COLOR: ColorTransform = { mul: [1, 1, 1, 1], add: [0, 0, 0] };
const NONE = 0xffff;

const multiply = (p: Matrix, c: Matrix): Matrix => [
  p[0] * c[0] + p[2] * c[1],
  p[1] * c[0] + p[3] * c[1],
  p[0] * c[2] + p[2] * c[3],
  p[1] * c[2] + p[3] * c[3],
  p[0] * c[4] + p[2] * c[5] + p[4],
  p[1] * c[4] + p[3] * c[5] + p[5],
];

/** The parent's transform applied after the child's. */
const combine = (p: ColorTransform, c: ColorTransform): ColorTransform => ({
  mul: [c.mul[0] * p.mul[0], c.mul[1] * p.mul[1], c.mul[2] * p.mul[2], c.mul[3] * p.mul[3]],
  add: [
    c.add[0] * p.mul[0] + p.add[0],
    c.add[1] * p.mul[1] + p.add[1],
    c.add[2] * p.mul[2] + p.add[2],
  ],
});

interface Triangle {
  texture: number;
  /** Draw command it came from: a pixel is blended once per command, so shared edges leave no seam. */
  command: number;
  xy: number[];
  uv: number[];
  color: ColorTransform;
  blend: number;
}

export interface Rendered {
  width: number;
  height: number;
  /** Straight (not premultiplied) RGBA8. */
  rgba: Uint8Array;
  warnings: string[];
}

export class RenderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RenderError";
  }
}

/** Decoded textures of one file, shared across renders. */
export class TextureCache {
  private readonly sc: ScFile;
  private readonly decoded = new Map<number, AstcTexture>();

  constructor(sc: ScFile) {
    this.sc = sc;
  }

  get(index: number): AstcTexture {
    let texture = this.decoded.get(index);
    if (!texture) {
      const source = this.sc.textures[index];
      if (!source) throw new RenderError(`missing texture ${index}`);
      texture = new AstcTexture(source.ktx);
      this.decoded.set(index, texture);
    }
    return texture;
  }

  get errors(): number {
    let total = 0;
    for (const texture of this.decoded.values()) total += texture.errors;
    return total;
  }
}

function collect(sc: ScFile, exportName: string, warnings: Set<string>): Triangle[] {
  const triangles: Triangle[] = [];
  let commandCount = 0;
  const visit = (
    id: number,
    matrix: Matrix,
    color: ColorTransform,
    blend: number,
    depth: number,
  ) => {
    if (depth > 32) throw new RenderError(`${exportName}: clips nest too deeply`);
    const commands = sc.shapes.get(id);
    if (commands) {
      for (const command of commands) {
        const commandId = commandCount++;
        const xy: number[] = [];
        for (let k = 0; k < command.count; k++) {
          const x = command.xy[k * 2];
          const y = command.xy[k * 2 + 1];
          xy.push(
            matrix[0] * x + matrix[2] * y + matrix[4],
            matrix[1] * x + matrix[3] * y + matrix[5],
          );
        }
        for (let k = 0; k + 2 < command.count; k++) {
          const corners = [k, k + 1, k + 2];
          triangles.push({
            texture: command.texture,
            command: commandId,
            xy: corners.flatMap((i) => [xy[i * 2], xy[i * 2 + 1]]),
            uv: corners.flatMap((i) => [command.uv[i * 2], command.uv[i * 2 + 1]]),
            color,
            blend,
          });
        }
      }
      return;
    }
    const clip = sc.clips.get(id);
    if (!clip) {
      if (sc.masks.has(id)) warnings.add("skipped a mask");
      return; // otherwise a text field
    }
    const bank = sc.banks[clip.bank];
    if (!bank) throw new RenderError(`${exportName}: missing matrix bank ${clip.bank}`);
    const count = clip.frames[0] ?? 0;
    for (let e = 0; e < count; e++) {
      const child = clip.elements[e * 3];
      const m = clip.elements[e * 3 + 1];
      const c = clip.elements[e * 3 + 2];
      const childId = clip.children[child];
      if (childId === undefined) throw new RenderError(`${exportName}: bad child index ${child}`);
      if (clip.names[child]) continue;
      // A child's own blend mode applies to everything under it.
      let childBlend = clip.blend[child] || blend;
      if (!SUPPORTED_BLENDS.has(childBlend)) {
        warnings.add(`drew blend mode ${childBlend} as normal`);
        childBlend = BLEND.normal;
      }
      const childMatrix =
        m === NONE
          ? IDENTITY
          : (Array.from(bank.matrices.subarray(m * 6, m * 6 + 6)) as unknown as Matrix);
      let childColor = NO_COLOR;
      if (c !== NONE) {
        const v = bank.colors.subarray(c * 7, c * 7 + 7);
        childColor = {
          mul: [v[0] / 255, v[1] / 255, v[2] / 255, v[3] / 255],
          add: [v[4], v[5], v[6]],
        };
      }
      visit(
        childId,
        multiply(matrix, childMatrix),
        combine(color, childColor),
        childBlend,
        depth + 1,
      );
    }
  };
  const root = sc.exports.get(exportName);
  if (root === undefined) throw new RenderError(`no export named ${exportName}`);
  visit(root, IDENTITY, NO_COLOR, BLEND.normal, 0);
  return triangles;
}

/** Render an export so that its longer side is `size` pixels. */
export function renderExport(
  sc: ScFile,
  exportName: string,
  size: number,
  cache: TextureCache,
): Rendered {
  const warnings = new Set<string>();
  const triangles = collect(sc, exportName, warnings);
  if (!triangles.length) throw new RenderError(`${exportName}: nothing to draw`);

  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const t of triangles) {
    for (let k = 0; k < 3; k++) {
      x0 = Math.min(x0, t.xy[k * 2]);
      x1 = Math.max(x1, t.xy[k * 2]);
      y0 = Math.min(y0, t.xy[k * 2 + 1]);
      y1 = Math.max(y1, t.xy[k * 2 + 1]);
    }
  }
  const scale = size / Math.max(x1 - x0, y1 - y0);
  const width = Math.max(1, Math.ceil((x1 - x0) * scale));
  const height = Math.max(1, Math.ceil((y1 - y0) * scale));
  const out = new Float32Array(width * height * 4); // premultiplied, 0..1
  const blended = new Int32Array(width * height).fill(-1);
  const sum = [0, 0, 0, 0];
  const texel = [0, 0, 0, 0];

  for (const t of triangles) {
    const texture = cache.get(t.texture);
    const p = [0, 1, 2].map((k) => [(t.xy[k * 2] - x0) * scale, (t.xy[k * 2 + 1] - y0) * scale]);
    const area =
      (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    const minX = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0])));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])));
    const minY = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1])));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const cx = x + 0.5;
        const cy = y + 0.5;
        const w0 = ((p[1][0] - cx) * (p[2][1] - cy) - (p[2][0] - cx) * (p[1][1] - cy)) / area;
        const w1 = ((p[2][0] - cx) * (p[0][1] - cy) - (p[0][0] - cx) * (p[2][1] - cy)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
        const i = y * width + x;
        if (blended[i] === t.command) continue;
        blended[i] = t.command;

        // Bilinear sample of the (premultiplied) texture.
        const u = (w0 * t.uv[0] + w1 * t.uv[2] + w2 * t.uv[4]) * texture.width - 0.5;
        const v = (w0 * t.uv[1] + w1 * t.uv[3] + w2 * t.uv[5]) * texture.height - 0.5;
        const ix = Math.floor(u);
        const iy = Math.floor(v);
        const fx = u - ix;
        const fy = v - iy;
        sum.fill(0);
        for (const [dx, dy, weight] of [
          [0, 0, (1 - fx) * (1 - fy)],
          [1, 0, fx * (1 - fy)],
          [0, 1, (1 - fx) * fy],
          [1, 1, fx * fy],
        ] as const) {
          texture.texel(ix + dx, iy + dy, texel);
          for (let c = 0; c < 4; c++) sum[c] = sum[c] + texel[c] * weight;
        }
        const alpha = (sum[3] / 255) * t.color.mul[3];
        if (alpha <= 0) continue;
        const o = i * 4;
        for (let c = 0; c < 3; c++) {
          // Colour transforms apply to straight colour; the buffer holds premultiplied colour.
          const straight = sum[c] / sum[3];
          const src = Math.min(1, (straight * 255 * t.color.mul[c] + t.color.add[c]) / 255) * alpha;
          const dst = out[o + c];
          out[o + c] =
            t.blend === BLEND.add
              ? Math.min(1, src + dst)
              : t.blend === BLEND.screen
                ? src + dst - src * dst
                : src + dst * (1 - alpha);
        }
        out[o + 3] = alpha + out[o + 3] * (1 - alpha);
      }
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const a = out[i * 4 + 3];
    rgba[i * 4 + 3] = Math.round(a * 255);
    for (let c = 0; c < 3; c++) {
      rgba[i * 4 + c] = a > 0 ? Math.round(Math.min(1, out[i * 4 + c] / a) * 255) : 0;
    }
  }
  return { width, height, rgba, warnings: [...warnings] };
}
