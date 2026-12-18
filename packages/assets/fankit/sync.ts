/**
 * Reads the Clash of Clans library of Supercell's Fan Kit and writes data/fankit.json: which image
 * to show for each item and level. Only links are stored; the images stay on the Fan Kit's CDN.
 *
 *   pnpm fankit:sync [--from listing.json] [--check]
 *
 * --from reads a saved listing instead of fetching it. --check fails if the file would change.
 * Run weekly by .github/workflows/sync-fankit.yml.
 */
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import gameData from "@cocoon/game-data/data/game-data.json" with { type: "json" };
import { z } from "zod";
import { ArtMap } from "../src/index.ts";
import { artItems, buildArtMap, type FanKitAsset } from "./match.ts";

/** The Clash of Clans library on fankit.supercell.com. */
const LISTING = "https://fankit.supercell.com/api/assets/search/338";
const OUT = new URL("../data/fankit.json", import.meta.url);

const Asset = z.object({
  title: z.string(),
  width: z.coerce.number(),
  height: z.coerce.number(),
  generic_url: z.string(),
});

// `data` is an object keyed by position, or an array when the keys happen to run 0, 1, 2...
const Page = z.object({
  hasMore: z.boolean(),
  data: z.union([z.array(Asset), z.record(z.string(), Asset)]),
});

async function fetchListing(): Promise<FanKitAsset[]> {
  const assets: FanKitAsset[] = [];
  for (let page = 1; page <= 500; page++) {
    const res = await fetch(`${LISTING}?limit=100&page=${page}&order=NEWEST`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Fan Kit listing page ${page}: HTTP ${res.status}`);
    const { data, hasMore } = Page.parse(await res.json());
    const items = Object.values(data);
    for (const item of items) {
      assets.push({
        title: item.title,
        width: item.width,
        height: item.height,
        url: item.generic_url,
      });
    }
    if (!hasMore || items.length === 0) return assets;
  }
  throw new Error("Fan Kit listing didn't end after 500 pages");
}

const { values } = parseArgs({
  options: { from: { type: "string" }, check: { type: "boolean" } },
});

const assets = values.from
  ? (JSON.parse(await readFile(values.from, "utf8")) as FanKitAsset[])
  : await fetchListing();
const items = artItems(gameData.items);
const map = ArtMap.parse(buildArtMap(assets, items));

const previous = await readFile(OUT, "utf8")
  .then((text) => ArtMap.parse(JSON.parse(text)))
  .catch(() => null);
const before = previous ? Object.keys(previous.icons).length : 0;
const after = Object.keys(map.icons).length;

// A broken listing or a renamed library shouldn't wipe the art: refuse a big drop.
if (after < before * 0.8) {
  throw new Error(`Only ${after} items have art now, down from ${before}; not writing.`);
}

const missing = items.filter((item) => !map.icons[item.key]).map((item) => item.key);
const levels = Object.values(map.icons).reduce((n, l) => n + Object.keys(l).length, 0);
console.log(
  `${assets.length} Fan Kit images → ${after} of ${items.length} items, ${levels} images.`,
);
console.log(`No art: ${missing.join(", ") || "none"}`);

const text = `${JSON.stringify(map, null, 2)}\n`;
const changed = text !== (await readFile(OUT, "utf8").catch(() => ""));
if (values.check) {
  if (changed) throw new Error("data/fankit.json is out of date; run pnpm fankit:sync");
} else if (changed) {
  await writeFile(OUT, text);
  console.log("Updated data/fankit.json");
} else {
  console.log("No changes");
}
