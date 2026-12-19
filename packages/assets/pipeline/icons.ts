/**
 * Draws item icons from the game's own files.
 *
 *   pnpm icons:extract [--out <dir>]
 *
 * Reads the art references in @cocoon/game-data's bundle: each research item's and resource's
 * `icon`, and each building and trap level's `art`, drawn over its `base` from
 * `sc/building_bases.sc`. Downloads the
 * `.sc` files (and the `.sctx` textures they use) for the bundle's fingerprint, kept under
 * `raw/<fingerprint>/` (gitignored), draws each icon and writes `icons/<key>.<hash>.webp` and
 * `icons.json` into `<out>` (by default the app's `public/game/`, also gitignored). Nothing here is
 * committed: CI runs this before each build, cached per fingerprint.
 *
 * One icon that fails to draw is reported and skipped (the app falls back for it). Errors that
 * would make every icon wrong, such as an unknown file format, stop the run.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import { parseArgs } from "node:util";
import { GameDataBundle } from "@cocoon/game-data";
import bundleJson from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import sharp from "sharp";
import { GAME_ICON_SIZE, GameArtManifest, resourceArtKey } from "../src/index.ts";
import { type Layer, RenderError, renderLayers, TextureCache, texturesOf } from "./render.ts";
import { readSc, type ScFile } from "./sc.ts";
import { readSctx } from "./sctx.ts";

const ASSET_BASE_URL = "https://game-assets.clashofclans.com";
/** Icons are drawn this many times larger, then scaled down for smooth edges. */
const SUPERSAMPLE = 4;
/** Fewer icons than this share of the references means something systemic broke. */
const MIN_SHARE = 0.9;
/** Where the game keeps the ground drawn under buildings. */
const BASES_FILE = "sc/building_bases.sc";

const root = new URL("..", import.meta.url).pathname;
const { values } = parseArgs({
  options: { out: { type: "string" } },
});
const outDir = values.out ?? join(root, "../../apps/cocoon/public/game");

const bundle = GameDataBundle.parse(bundleJson);
const fingerprint = bundle.fingerprint;

/** The game file at `path` for this game version, downloaded once. */
async function gameFile(path: string): Promise<Uint8Array> {
  const cached = join(root, "raw", fingerprint, path);
  try {
    return new Uint8Array(await readFile(cached));
  } catch {
    const url = `${ASSET_BASE_URL}/${fingerprint}/${path}`;
    console.log(`Downloading ${url}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`GET ${url}: HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    await mkdir(dirname(cached), { recursive: true });
    await writeFile(cached, bytes);
    return bytes;
  }
}

/** A loaded `.sc` file, with the `.sctx` textures downloaded so far. */
interface Loaded {
  path: string;
  sc: ScFile;
  textures: TextureCache;
  sctx: Map<string, Uint8Array>;
}

const loaded = new Map<string, Loaded>();
async function load(path: string): Promise<Loaded> {
  let file = loaded.get(path);
  if (!file) {
    const sc = readSc(await gameFile(path));
    const sctx = new Map<string, Uint8Array>();
    const textures = new TextureCache(sc, (name) => {
      const bytes = sctx.get(name);
      if (!bytes) throw new Error(`${path}: texture ${name} was not downloaded`);
      return readSctx(bytes);
    });
    file = { path, sc, textures, sctx };
    loaded.set(path, file);
  }
  return file;
}

/**
 * The export to draw for `name`. The game keeps some clips only as numbered variants
 * (`<name>_1`, `<name>_2`...), picking one at run time; the first one stands in for them.
 */
function exportIn(sc: ScFile, name: string): string | undefined {
  if (sc.exports.has(name)) return name;
  const variants = [...sc.exports.keys()]
    .filter((other) => other.startsWith(`${name}_`) && /^\d+$/.test(other.slice(name.length + 1)))
    .sort((a, b) => Number(a.slice(name.length + 1)) - Number(b.slice(name.length + 1)));
  return variants[0];
}

/** The export as a layer to draw, with the external textures it uses downloaded. */
async function layer(path: string, name: string): Promise<Layer> {
  const file = await load(path);
  const found = exportIn(file.sc, name);
  if (!found) throw new RenderError(`${path} has no export named ${name}`);
  for (const index of texturesOf(file.sc, found)) {
    const external = file.sc.textures[index]?.external;
    if (external && !file.sctx.has(external)) {
      file.sctx.set(external, await gameFile(posix.join(posix.dirname(path), external)));
    }
  }
  return { sc: file.sc, textures: file.textures, name: found };
}

/** What to draw for one item at one level: exports drawn over one another, bottom first. */
interface Job {
  key: string;
  level: number;
  layers: { file: string; name: string; optional?: boolean }[];
}

const jobs: Job[] = [];
for (const item of bundle.items) {
  if (item.icon) jobs.push({ key: item.key, level: 1, layers: [item.icon] });
  for (const { level, art } of item.levels) {
    if (!art) continue;
    const { base, ...main } = art;
    const under = base ? [{ file: BASES_FILE, name: base, optional: true }] : [];
    jobs.push({ key: item.key, level, layers: [...under, main] });
  }
}
for (const [resource, icon] of Object.entries(bundle.resourceIcons ?? {})) {
  jobs.push({ key: resourceArtKey(resource), level: 1, layers: [icon] });
}
// Draw file by file, so each file's textures are decoded while its icons are drawn.
jobs.sort((a, b) => (a.layers.at(-1)?.file ?? "").localeCompare(b.layers.at(-1)?.file ?? ""));

await rm(outDir, { recursive: true, force: true });
await mkdir(join(outDir, "icons"), { recursive: true });

const icons: Record<string, Record<string, string>> = {};
/** Icon file by item and what was drawn, so levels that look the same share one file. */
const drawnFiles = new Map<string, string>();
const skipped: string[] = [];
const notes = new Set<string>();
for (const job of jobs) {
  const what = job.layers.map((l) => `${l.file}:${l.name}`).join(" + ");
  try {
    let name = drawnFiles.get(`${job.key} ${what}`);
    if (!name) {
      const layers: Layer[] = [];
      for (const ref of job.layers) {
        try {
          layers.push(await layer(ref.file, ref.name));
        } catch (error) {
          if (!(ref.optional && error instanceof RenderError)) throw error;
          notes.add(`${job.key}: left out ${ref.name}: ${error.message}`);
        }
      }
      const drawn = renderLayers(layers, GAME_ICON_SIZE * SUPERSAMPLE);
      const webp = await sharp(drawn.rgba, {
        raw: { width: drawn.width, height: drawn.height, channels: 4 },
      })
        .resize(GAME_ICON_SIZE, GAME_ICON_SIZE, { fit: "inside", kernel: "lanczos3" })
        .webp({ quality: 90, alphaQuality: 100, effort: 4 })
        .toBuffer();
      const hash = createHash("sha256").update(webp).digest("hex").slice(0, 12);
      name = `icons/${job.key}.${hash}.webp`;
      await writeFile(join(outDir, name), webp);
      drawnFiles.set(`${job.key} ${what}`, name);
      for (const warning of drawn.warnings) notes.add(`${job.key}: ${warning}`);
    }
    icons[job.key] = { ...icons[job.key], [job.level]: name };
  } catch (error) {
    if (!(error instanceof RenderError)) throw error;
    skipped.push(`${job.key} level ${job.level} (${what}): ${error.message}`);
  }
}
for (const file of loaded.values()) {
  if (file.textures.errors) {
    throw new Error(`${file.path}: ${file.textures.errors} texture blocks could not be decoded`);
  }
}

// Keep only the levels where the icon changes.
for (const levels of Object.values(icons)) {
  let previous: string | undefined;
  for (const level of Object.keys(levels).sort((a, b) => Number(a) - Number(b))) {
    if (levels[level] === previous) delete levels[level];
    else previous = levels[level];
  }
}

const manifest = GameArtManifest.parse({ version: 2, fingerprint, icons });
await writeFile(join(outDir, "icons.json"), `${JSON.stringify(manifest)}\n`);

const drawn = jobs.length - skipped.length;
console.log(
  `Drew ${new Set(drawnFiles.values()).size} icons for ${drawn} of ${jobs.length} item levels (${fingerprint}) into ${outDir}`,
);
if (notes.size) console.log(`Notes:\n  ${[...notes].join("\n  ")}`);
if (skipped.length) console.log(`Skipped:\n  ${skipped.join("\n  ")}`);
if (drawn < jobs.length * MIN_SHARE) {
  console.error(`Only ${drawn} of ${jobs.length} item levels drew; stopping.`);
  process.exit(1);
}
