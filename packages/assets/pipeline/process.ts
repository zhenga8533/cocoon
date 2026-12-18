/** The art pipeline's steps, kept free of file system access so they can be tested. */
import { createHash } from "node:crypto";
import sharp from "sharp";
import { ART_KEY, type ManifestFile } from "../src/index.ts";

/** Longest side of a processed icon, in pixels: sharp at 64 CSS pixels on a 3× screen. */
export const ICON_SIZE = 192;

export interface ArtSource {
  key: string;
  /** The level the art first appears at; 1 for items whose art never changes. */
  level: number;
}

/**
 * Reads a raw file's name as `<key>.png` or `<key>@<level>.png` (also .webp and .jpg), e.g.
 * `town-hall@14.png` or `resource-gold.png`. Returns null for names that don't follow it.
 */
export function parseRawName(fileName: string): ArtSource | null {
  const match = /^([a-z0-9-]+)(?:@(\d+))?\.(png|webp|jpe?g)$/i.exec(fileName);
  if (!match?.[1]) return null;
  const key = match[1].toLowerCase();
  const level = match[2] ? Number(match[2]) : 1;
  if (!ART_KEY.test(key) || level < 1) return null;
  return { key, level };
}

/** Trims transparent edges, fits the art in an ICON_SIZE square and encodes it as WebP. */
export async function processIcon(input: Buffer): Promise<Buffer> {
  return sharp(input)
    .trim({ threshold: 1 })
    .resize({ width: ICON_SIZE, height: ICON_SIZE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82, alphaQuality: 90, effort: 6 })
    .toBuffer();
}

/** `<key>-<level>.<first 12 hex of sha256>.webp`: a new image gets a new name, so it can be cached forever. */
export function artFileName({ key, level }: ArtSource, data: Buffer): string {
  const hash = createHash("sha256").update(data).digest("hex").slice(0, 12);
  return `${key}-${level}.${hash}.webp`;
}

/** Collects processed files into a manifest. Two files for the same key and level are an error. */
export function buildManifest(files: readonly (ArtSource & { file: string })[]): ManifestFile {
  const icons: ManifestFile["icons"] = {};
  for (const { key, level, file } of files) {
    const levels = icons[key] ?? {};
    icons[key] = levels;
    if (levels[level]) throw new Error(`Two images for ${key} level ${level}`);
    levels[level] = file;
  }
  // Sorted, so the same art always gives the same manifest.
  const sorted = Object.fromEntries(
    Object.keys(icons)
      .sort()
      .map((key) => [
        key,
        Object.fromEntries(
          Object.entries(icons[key] ?? {}).sort(([a], [b]) => Number(a) - Number(b)),
        ),
      ]),
  );
  return { version: 1, icons: sorted };
}
