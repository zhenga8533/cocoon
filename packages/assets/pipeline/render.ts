/**
 * Renders exported movie clips from `.sc` files to RGBA pixels, at frame 0 or, for intro
 * animations, at rest (see `restingFrame`).
 *
 * Shapes are textured triangle strips; clips place children with an affine matrix and a colour
 * transform. Text fields are left out. Children with an instance name are parts the game's code
 * finds and changes at run time; they are drawn as they are unless `LAYER_RULES` says otherwise.
 * Blend modes normal, multiply, screen and add are drawn; masks and other blend modes are not
 * supported and are reported (masks skipped, other modes drawn as normal).
 */
import { AstcTexture } from "./astc.ts";
import type { ScFile } from "./sc.ts";

/**
 * What to do with a named child, by name; any other name is drawn as it is. These are the game's
 * own layer names, shared by every item that has the part, so new items need no new rules.
 */
const LAYER_RULES: readonly [RegExp, "hide" | "last"][] = [
  // How full a storage is: the last frame is full.
  [/^(resource|Coins(Back|Front|Roof)Full)$/, "last"],
  // Run-time UI: health and progress bars, the upgrade lever, the builder at work...
  [/^(alt_mode|hero_health_bar|progress_bar|heal_ability|gearup|builder_out|clock_fast)$/, "hide"],
  [/^Coins(Back|Front|Roof)Half$/, "hide"],
  // Effects that play over the art: smoke, fire, sparkles.
  [/smoke|^effect_/, "hide"],
];

const layerRule = (name: string) => LAYER_RULES.find(([pattern]) => pattern.test(name))?.[1];

type Matrix = readonly [number, number, number, number, number, number];
interface ColorTransform {
  mul: readonly [number, number, number, number];
  add: readonly [number, number, number];
}

/** Blend modes, as numbered in `.sc` files (after Flash's). */
const BLEND = { normal: 0, multiply: 3, screen: 4, add: 8 } as const;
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
  textures: TextureCache;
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

const noExternalTextures = (name: string): never => {
  throw new RenderError(`no loader for the external texture ${name}`);
};

/** One export to draw, from the file it is in. */
export interface Layer {
  sc: ScFile;
  textures: TextureCache;
  name: string;
}

/** Indexes of the textures an export can use, in any frame. */
export function texturesOf(sc: ScFile, exportName: string): Set<number> {
  const used = new Set<number>();
  const seen = new Set<number>();
  const visit = (id: number) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const command of sc.shapes.get(id) ?? []) used.add(command.texture);
    for (const child of sc.clips.get(id)?.children ?? []) visit(child);
  };
  const root = sc.exports.get(exportName);
  if (root !== undefined) visit(root);
  return used;
}

/**
 * Decoded textures of one file, shared across renders. Only the most recently used few stay
 * decoded: files like `buildings.sc` have far more texture than is worth holding in memory.
 */
export class TextureCache {
  private readonly sc: ScFile;
  private readonly external: (name: string) => AstcTexture;
  private readonly decoded = new Map<number, AstcTexture>();
  private evictedErrors = 0;
  static readonly KEEP = 8;

  /** `external` loads a texture the file keeps in a separate `.sctx` file. */
  constructor(sc: ScFile, external: (name: string) => AstcTexture = noExternalTextures) {
    this.sc = sc;
    this.external = external;
  }

  get(index: number): AstcTexture {
    let texture = this.decoded.get(index);
    if (texture) {
      this.decoded.delete(index); // re-inserted below as the most recently used
    } else {
      const source = this.sc.textures[index];
      if (!source) throw new RenderError(`missing texture ${index}`);
      texture = source.ktx ? AstcTexture.fromKtx(source.ktx) : this.external(source.external ?? "");
      for (const [oldest, old] of this.decoded) {
        if (this.decoded.size < TextureCache.KEEP) break;
        this.evictedErrors += old.errors;
        this.decoded.delete(oldest);
      }
    }
    this.decoded.set(index, texture);
    return texture;
  }

  /** Invalid or unsupported blocks met so far. */
  get errors(): number {
    let total = this.evictedErrors;
    for (const texture of this.decoded.values()) total += texture.errors;
    return total;
  }
}

/** Counts draw commands across the layers of one render. */
interface Counter {
  commands: number;
}

function collect(layer: Layer, warnings: Set<string>, counter: Counter): Triangle[] {
  const { sc, textures, name: exportName } = layer;
  const triangles: Triangle[] = [];
  /** `frame` -1 is the clip's last frame. */
  const visit = (
    id: number,
    matrix: Matrix,
    color: ColorTransform,
    blend: number,
    depth: number,
    frame: number,
  ) => {
    if (depth > 32) throw new RenderError(`${exportName}: clips nest too deeply`);
    const commands = sc.shapes.get(id);
    if (commands) {
      for (const command of commands) {
        const commandId = counter.commands++;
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
            textures,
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
    const shown = frame < 0 ? clip.frames.length - 1 : frame;
    let first = 0;
    for (let f = 0; f < shown; f++) first += clip.frames[f];
    const last = first + (clip.frames[shown] ?? 0);
    for (let e = first; e < last; e++) {
      const child = clip.elements[e * 3];
      const m = clip.elements[e * 3 + 1];
      const c = clip.elements[e * 3 + 2];
      const childId = clip.children[child];
      if (childId === undefined) throw new RenderError(`${exportName}: bad child index ${child}`);
      const rule = clip.names[child] ? layerRule(clip.names[child]) : undefined;
      if (rule === "hide") continue;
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
        rule === "last" ? -1 : 0,
      );
    }
  };
  const root = sc.exports.get(exportName);
  if (root === undefined) throw new RenderError(`no export named ${exportName}`);
  visit(root, IDENTITY, NO_COLOR, BLEND.normal, 0, restingFrame(sc, root));
  return triangles;
}

/**
 * The frame to draw an exported clip at: 0, unless one of its named parts starts faded out. That
 * is an intro animation (an equipment icon's `gear_icon` fades and grows in behind a sparkle), so
 * it is drawn at its last frame, where it comes to rest. Looping clips, such as idle buildings,
 * stay at frame 0.
 */
export function restingFrame(sc: ScFile, id: number): number {
  const clip = sc.clips.get(id);
  const bank = clip && sc.banks[clip.bank];
  if (!clip || !bank) return 0;
  for (let e = 0; e < (clip.frames[0] ?? 0); e++) {
    const c = clip.elements[e * 3 + 2] as number;
    const named = clip.names[clip.elements[e * 3] as number];
    if (named && c !== NONE && bank.colors[c * 7 + 3] !== 255) return clip.frames.length - 1;
  }
  return 0;
}

/** Render exports over one another, the first at the bottom, so the longer side is `size` px. */
export function renderLayers(layers: Layer[], size: number): Rendered {
  const warnings = new Set<string>();
  const counter: Counter = { commands: 0 };
  const triangles = layers.flatMap((layer) => collect(layer, warnings, counter));
  if (!triangles.length) {
    throw new RenderError(`${layers.map((layer) => layer.name).join(" + ")}: nothing to draw`);
  }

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
  const sum = new Float64Array(4);
  const texel = new Float64Array(16);

  for (const t of triangles) {
    const texture = t.textures.get(t.texture);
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
        // Unrolled: this loop runs for every pixel of every triangle.
        texture.texel(ix, iy, texel, 0);
        texture.texel(ix + 1, iy, texel, 4);
        texture.texel(ix, iy + 1, texel, 8);
        texture.texel(ix + 1, iy + 1, texel, 12);
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        for (let c = 0; c < 4; c++) {
          sum[c] = texel[c] * w00 + texel[4 + c] * w10 + texel[8 + c] * w01 + texel[12 + c] * w11;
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
                : t.blend === BLEND.multiply
                  ? src * dst + src * (1 - out[o + 3]) + dst * (1 - alpha)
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

/** Render one export so that its longer side is `size` pixels. */
export function renderExport(
  sc: ScFile,
  exportName: string,
  size: number,
  textures: TextureCache,
): Rendered {
  return renderLayers([{ sc, textures, name: exportName }], size);
}
