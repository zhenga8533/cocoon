/**
 * Turns downloaded game data files into the validated bundle the app uses.
 *
 *   pnpm data:extract [--raw raw/<fingerprint>] [--app-version <x.y.z>]
 *
 * Without --raw it uses the most recently downloaded fingerprint. `--app-version` records which app
 * version the data is for (see `pnpm data:check`). Writes data/game-data.json.
 */
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { parseSupercellCsv } from "./csv.ts";
import { decodeDataFile } from "./decode.ts";
import {
  CAPITAL_FILES,
  type CapitalFile,
  DATA_FILES,
  type DataFile,
  DISTRICT_LAYOUT_PATH,
} from "./files.ts";
import {
  buildBundle,
  type CapitalInput,
  readTexts,
  StartingLayout,
  type Tables,
} from "./normalize.ts";

const { values } = parseArgs({
  options: {
    raw: { type: "string" },
    out: { type: "string" },
    "app-version": { type: "string" },
  },
});

const root = new URL("..", import.meta.url).pathname;

async function latestRawDir(): Promise<string> {
  const rawRoot = join(root, "raw");
  const dirs = await readdir(rawRoot).catch(() => []);
  const dated = await Promise.all(
    dirs.map(async (name) => ({ name, mtime: (await stat(join(rawRoot, name))).mtimeMs })),
  );
  const latest = dated.sort((a, b) => b.mtime - a.mtime)[0];
  if (!latest) throw new Error("No downloaded data in raw/. Run pnpm data:fetch first.");
  return join(rawRoot, latest.name);
}

const rawDir = values.raw ?? (await latestRawDir());
const outFile = values.out ?? join(root, "data", "game-data.json");

const manifest = z
  .looseObject({ sha: z.string(), version: z.string().optional() })
  .parse(JSON.parse(await readFile(join(rawDir, "fingerprint.json"), "utf8")));

const readCsv = async (path: string) => {
  try {
    return parseSupercellCsv(decodeDataFile(await readFile(join(rawDir, path))));
  } catch (err) {
    throw new Error(`${path}: ${err instanceof Error ? err.message : err}`, { cause: err });
  }
};

const files = Object.keys(DATA_FILES) as DataFile[];
const parsed = Object.fromEntries(
  await Promise.all(files.map(async (file) => [file, await readCsv(DATA_FILES[file])] as const)),
) as Record<DataFile, Awaited<ReturnType<typeof readCsv>>>;
const { texts: textTable, ...tables } = parsed;

/** The Clan Capital's files and district layouts, or nothing when they weren't downloaded. */
async function readCapitalInput(): Promise<CapitalInput | undefined> {
  const capitalFiles = Object.keys(CAPITAL_FILES) as CapitalFile[];
  const present = await Promise.all(
    capitalFiles.map((file) =>
      stat(join(rawDir, CAPITAL_FILES[file])).then(
        () => true,
        () => false,
      ),
    ),
  );
  if (present.some((p) => !p)) {
    console.warn("warning: no Clan Capital files in this download; the bundle leaves it out");
    return undefined;
  }
  const capitalTables = Object.fromEntries(
    await Promise.all(
      capitalFiles.map(async (file) => [file, await readCsv(CAPITAL_FILES[file])] as const),
    ),
  ) as CapitalInput["tables"];
  const layouts = new Map<string, StartingLayout>();
  for (const entry of capitalTables.districts.entries) {
    const path = String(entry.rows[0]?.Json ?? "");
    if (!DISTRICT_LAYOUT_PATH.test(path)) throw new Error(`${entry.name}: odd layout "${path}"`);
    const json: unknown = JSON.parse(await readFile(join(rawDir, path), "utf8"));
    layouts.set(path, StartingLayout.parse(json));
  }
  return { tables: capitalTables, layouts };
}
const capital = await readCapitalInput();

const { bundle, warnings } = buildBundle({
  tables: tables satisfies Tables,
  texts: readTexts(textTable),
  fingerprint: manifest.sha,
  ...(manifest.version ? { gameVersion: manifest.version } : {}),
  ...(values["app-version"] ? { appVersion: values["app-version"] } : {}),
  extractedAt: new Date().toISOString(),
  ...(capital ? { capital } : {}),
});

await writeFile(outFile, `${JSON.stringify(bundle, null, 2)}\n`);

const counts = new Map<string, number>();
for (const item of bundle.items) {
  const group = `${item.village} ${item.kind}`;
  counts.set(group, (counts.get(group) ?? 0) + 1);
}
console.log(`Wrote ${bundle.items.length} items to ${outFile}`);
for (const [group, count] of counts) console.log(`  ${group}: ${count}`);
for (const warning of warnings) console.warn(`warning: ${warning}`);
