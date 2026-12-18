/**
 * Draws item icons from the game's own files.
 *
 *   pnpm icons:extract [--out <dir>]
 *
 * Reads the icon references (`icon: { file, name }`) in @cocoon/game-data's bundle, downloads the
 * `.sc` files they name for the bundle's fingerprint (kept under `raw/<fingerprint>/`, gitignored),
 * draws each icon and writes `icons/<key>.<hash>.webp` and `icons.json` into `<out>` (by default
 * the app's `public/game/`, also gitignored). Nothing here is committed: CI runs this before each
 * build, cached per fingerprint.
 *
 * One icon that fails to draw is reported and skipped (the app falls back for it). Errors that
 * would make every icon wrong, such as an unknown file format, stop the run.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { type ArtRef, GameDataBundle } from "@cocoon/game-data";
import bundleJson from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import sharp from "sharp";
import { GAME_ICON_SIZE, GameArtManifest } from "../src/index.ts";
import { RenderError, renderExport, TextureCache } from "./render.ts";
import { readSc } from "./sc.ts";

const ASSET_BASE_URL = "https://game-assets.clashofclans.com";
/** Icons are drawn this many times larger, then scaled down for smooth edges. */
const SUPERSAMPLE = 4;
/** Fewer icons than this share of the references means something systemic broke. */
const MIN_SHARE = 0.9;

const root = new URL("..", import.meta.url).pathname;
const { values } = parseArgs({
  options: { out: { type: "string" } },
});
const outDir = values.out ?? join(root, "../../apps/cocoon/public/game");

const bundle = GameDataBundle.parse(bundleJson);
const fingerprint = bundle.fingerprint;

/** The `.sc` file at `path` for this game version, downloaded once. */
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

const byFile = new Map<string, { key: string; icon: ArtRef }[]>();
for (const item of bundle.items) {
  if (!item.icon) continue;
  byFile.set(item.icon.file, [
    ...(byFile.get(item.icon.file) ?? []),
    { key: item.key, icon: item.icon },
  ]);
}
const wanted = [...byFile.values()].reduce((n, list) => n + list.length, 0);

await rm(outDir, { recursive: true, force: true });
await mkdir(join(outDir, "icons"), { recursive: true });

const icons: Record<string, string> = {};
const skipped: string[] = [];
for (const [file, list] of byFile) {
  const sc = readSc(await gameFile(file));
  const textures = new TextureCache(sc);
  for (const { key, icon } of list) {
    try {
      const drawn = renderExport(sc, icon.name, GAME_ICON_SIZE * SUPERSAMPLE, textures);
      const webp = await sharp(drawn.rgba, {
        raw: { width: drawn.width, height: drawn.height, channels: 4 },
      })
        .resize(GAME_ICON_SIZE, GAME_ICON_SIZE, { fit: "inside", kernel: "lanczos3" })
        .webp({ quality: 90, alphaQuality: 100, effort: 6 })
        .toBuffer();
      const hash = createHash("sha256").update(webp).digest("hex").slice(0, 12);
      const name = `icons/${key}.${hash}.webp`;
      await writeFile(join(outDir, name), webp);
      icons[key] = name;
      for (const warning of drawn.warnings) console.log(`  ${key}: ${warning}`);
    } catch (error) {
      if (!(error instanceof RenderError)) throw error;
      skipped.push(`${key} (${icon.name}): ${error.message}`);
    }
  }
  if (textures.errors) {
    throw new Error(`${file}: ${textures.errors} texture blocks could not be decoded`);
  }
}

const manifest = GameArtManifest.parse({ version: 1, fingerprint, icons });
await writeFile(join(outDir, "icons.json"), `${JSON.stringify(manifest)}\n`);

const drawn = Object.keys(icons).length;
console.log(`Drew ${drawn} of ${wanted} icons for ${fingerprint} into ${outDir}`);
if (skipped.length) console.log(`Skipped:\n  ${skipped.join("\n  ")}`);
if (drawn < wanted * MIN_SHARE) {
  console.error(`Only ${drawn} of ${wanted} icons drew; stopping.`);
  process.exit(1);
}
