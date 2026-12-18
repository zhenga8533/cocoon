/**
 * Turns raw art into the icons the app serves.
 *
 *   pnpm art:build [--raw raw] [--out dist/art]
 *
 * Reads every image under raw/ named `<key>.png` or `<key>@<level>.png` (see README.md), checks
 * each key against the game data, and writes content-hashed WebP files and manifest.json to the
 * output folder, which is emptied first.
 */
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import gameData from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { resourceArtKey } from "../src/index.ts";
import {
  type ArtSource,
  artFileName,
  buildManifest,
  parseRawName,
  processIcon,
} from "./process.ts";

const RESOURCES = [
  "gold",
  "elixir",
  "darkElixir",
  "gems",
  "builderGold",
  "builderElixir",
  "shinyOre",
  "glowyOre",
  "starryOre",
];

const { values } = parseArgs({ options: { raw: { type: "string" }, out: { type: "string" } } });
const root = new URL("..", import.meta.url).pathname;
const rawDir = values.raw ?? join(root, "raw");
const outDir = values.out ?? join(root, "dist", "art");

const known = new Set([
  ...gameData.items.map((item) => item.key),
  ...RESOURCES.map(resourceArtKey),
]);

const paths = (
  await readdir(rawDir, { recursive: true }).catch(() => {
    throw new Error(`No raw art in ${rawDir}. See packages/assets/README.md.`);
  })
).map((path) => join(rawDir, path));

const sources: (ArtSource & { path: string })[] = [];
const skipped: string[] = [];
for (const path of paths) {
  const source = parseRawName(basename(path));
  if (!source) continue;
  if (!known.has(source.key)) skipped.push(basename(path));
  else sources.push({ ...source, path });
}

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

const files = await Promise.all(
  sources.map(async (source) => {
    const data = await processIcon(await readFile(source.path));
    const file = artFileName(source, data);
    await writeFile(join(outDir, file), data);
    return { key: source.key, level: source.level, file, bytes: data.length };
  }),
);
const manifest = buildManifest(files);
await writeFile(join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

const kib = Math.round(files.reduce((sum, f) => sum + f.bytes, 0) / 1024);
console.log(
  `Wrote ${files.length} icons (${kib} KiB) for ${Object.keys(manifest.icons).length} keys to ${outDir}`,
);
if (skipped.length > 0) {
  console.warn(
    `Skipped ${skipped.length} files whose key isn't in the game data: ${skipped.join(", ")}`,
  );
}
const missing = [...known].filter(
  (key) => !manifest.icons[key] && !key.endsWith("-bb") && !key.includes("-bb-"),
);
if (missing.length > 0)
  console.log(`Home village keys with no art yet (${missing.length}): ${missing.join(", ")}`);
