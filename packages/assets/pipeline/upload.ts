/**
 * Uploads built art to the R2 bucket the app serves /art/ from.
 *
 *   pnpm art:upload [--bucket cocoon-art] [--from dist/art]
 *
 * Needs wrangler to be logged in (or CLOUDFLARE_API_TOKEN set). Icons go first and manifest.json
 * last, so the app never sees a manifest that names files not uploaded yet. File names are content
 * hashes, so uploading again only replaces identical files.
 */
import { execFile } from "node:child_process";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs, promisify } from "node:util";
import { ART_FILE } from "../src/index.ts";

const run = promisify(execFile);
const { values } = parseArgs({
  options: { bucket: { type: "string" }, from: { type: "string" } },
});
const root = new URL("..", import.meta.url).pathname;
const bucket = values.bucket ?? "cocoon-art";
const from = values.from ?? join(root, "dist", "art");

const files = (await readdir(from)).filter((name) => ART_FILE.test(name));
if (files.length === 0) throw new Error(`No built art in ${from}. Run pnpm art:build first.`);

async function put(name: string, contentType: string, cacheControl: string) {
  await run("pnpm", [
    "--filter",
    "cocoon",
    "exec",
    "wrangler",
    "r2",
    "object",
    "put",
    `${bucket}/${name}`,
    "--remote",
    `--file=${join(from, name)}`,
    `--content-type=${contentType}`,
    `--cache-control=${cacheControl}`,
  ]);
}

let done = 0;
// A few at a time: each upload is its own wrangler process.
for (let i = 0; i < files.length; i += 8) {
  await Promise.all(
    files
      .slice(i, i + 8)
      .map((name) => put(name, "image/webp", "public, max-age=31536000, immutable")),
  );
  done += files.slice(i, i + 8).length;
  console.log(`Uploaded ${done} of ${files.length}`);
}
await put("manifest.json", "application/json", "public, max-age=300");
console.log(`Uploaded manifest.json to ${bucket}`);
