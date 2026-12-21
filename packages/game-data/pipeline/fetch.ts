/**
 * Downloads the game data files for one game version from Supercell's asset CDN.
 *
 *   pnpm data:fetch --fingerprint <sha>
 *
 * The fingerprint (a sha) names a game version's content. It is in `assets/fingerprint.json` inside
 * the game's app package. Files are saved untouched under `raw/<fingerprint>/`, which is gitignored.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { parseSupercellCsv } from "./csv.ts";
import { decodeDataFile } from "./decode.ts";
import { ASSET_BASE_URL, CAPITAL_FILES, DATA_FILES, DISTRICT_LAYOUT_PATH } from "./files.ts";

const Fingerprint = z.looseObject({
  sha: z.string(),
  version: z.string().optional(),
  files: z.array(z.looseObject({ file: z.string(), sha: z.string() })),
});

const { values } = parseArgs({
  options: {
    fingerprint: { type: "string", short: "f" },
    out: { type: "string" },
  },
});

const fingerprint = values.fingerprint ?? process.env.COC_FINGERPRINT;
if (!fingerprint || !/^[0-9a-f]{40}$/i.test(fingerprint)) {
  console.error("Usage: pnpm data:fetch --fingerprint <40-character sha>");
  process.exit(1);
}

const root = new URL("..", import.meta.url).pathname;
const outDir = values.out ?? join(root, "raw", fingerprint);
const base = `${ASSET_BASE_URL}/${fingerprint}`;

async function download(path: string): Promise<Uint8Array> {
  const response = await fetch(`${base}/${path}`);
  if (!response.ok) throw new Error(`GET ${base}/${path}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function save(path: string, bytes: Uint8Array) {
  const target = join(outDir, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
}

const manifestBytes = await download("fingerprint.json");
const manifest = Fingerprint.parse(JSON.parse(new TextDecoder().decode(manifestBytes)));
await save("fingerprint.json", manifestBytes);
console.log(`Fingerprint ${manifest.sha}${manifest.version ? ` (game ${manifest.version})` : ""}`);

const available = new Set(manifest.files.map((f) => f.file));
for (const path of [...Object.values(DATA_FILES), ...Object.values(CAPITAL_FILES)]) {
  if (!available.has(path)) throw new Error(`${path} is not in this version's fingerprint.json`);
  await save(path, await download(path));
  console.log(`  ${path}`);
}

// The districts' starting layouts aren't in fingerprint.json: the districts file names them.
const districtsBytes = await download(CAPITAL_FILES.districts);
for (const entry of parseSupercellCsv(decodeDataFile(districtsBytes)).entries) {
  const path = String(entry.rows[0]?.Json ?? "");
  if (!DISTRICT_LAYOUT_PATH.test(path)) {
    throw new Error(`${CAPITAL_FILES.districts}: ${entry.name} names an odd layout "${path}"`);
  }
  await save(path, await download(path));
  console.log(`  ${path}`);
}
console.log(`Saved to ${outDir}`);
