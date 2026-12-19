import { z } from "zod";

/**
 * Where the app serves icons drawn from the game's own files. `pnpm icons:extract` writes them into
 * the app's public folder at build time; they are never committed (see README.md).
 */
export const GAME_ART_BASE = "/game/";

/** An extracted icon, by content hash: `icons/<key>.<hash>.webp`. */
export const GAME_ICON_FILE = /^icons\/[a-z0-9]+(-[a-z0-9]+)*\.[0-9a-f]{12}\.webp$/;

/** Pixel size of the longer side of every extracted icon. */
export const GAME_ICON_SIZE = 128;

/**
 * Supercell's Fan Kit, where the app links images the game files don't give yet. The app links to them there; no art is copied into
 * this repository or re-hosted (see README.md).
 */
export const FANKIT_CDN = "https://media.ffycdn.net/eu/supercell/";

/** An art key: a game-data item key, or `resource-<name>` for a resource. */
export const ART_KEY = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** A Fan Kit file, as named on the CDN: `<id>.<ext>`. The CDN converts each to WebP on request. */
export const ART_FILE = /^[A-Za-z0-9_-]{6,64}\.(png|psd|webp)$/i;

/**
 * `data/fankit.json`, written by `pnpm fankit:sync`: for each art key, the levels that have their
 * own image, each mapped to its Fan Kit file. Level 0 is art that doesn't belong to one level.
 */
export const ArtMap = z.object({
  version: z.literal(1),
  icons: z.record(
    z.string().regex(ART_KEY),
    z
      .record(z.string().regex(/^\d+$/), z.string().regex(ART_FILE))
      .refine((levels) => Object.keys(levels).length > 0, "an item needs at least one image"),
  ),
});
export type ArtMap = z.infer<typeof ArtMap>;

/**
 * `/game/icons.json`: the game version the icons came from, and for each item the levels whose
 * look changes, each mapped to its icon (troops and the like have one, at level 1).
 */
export const GameArtManifest = z.object({
  version: z.literal(2),
  fingerprint: z.string().regex(/^[0-9a-f]{40}$/),
  icons: z.record(
    z.string().regex(ART_KEY),
    z
      .record(z.string().regex(/^\d+$/), z.string().regex(GAME_ICON_FILE))
      .refine((levels) => Object.keys(levels).length > 0, "an item needs at least one icon"),
  ),
});
export type GameArtManifest = z.infer<typeof GameArtManifest>;

/** Everything the app knows about art; either source may be missing. */
export interface Art {
  game: GameArtManifest | null;
  fankit: ArtMap | null;
}

/** The icon to show for an item: the game's own icon when there is one, else Fan Kit art. */
export function artUrl(art: Art, key: string, level = 1, px = 48): string | null {
  const file = art.game && atLevel(art.game.icons[key], level);
  if (file) return `${GAME_ART_BASE}${file}`;
  return art.fankit ? iconUrl(art.fankit, key, level, px) : null;
}

/** The art key for a resource, e.g. `darkElixir` → `resource-dark-elixir`. */
export function resourceArtKey(resource: string): string {
  return `resource-${resource.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** Widths the CDN is asked for, so a handful of sizes cover every icon and stay cached. */
const WIDTHS = [64, 128, 256, 512];

/** The smallest of `WIDTHS` that is sharp at `px` CSS pixels on a 2× screen. */
export function artWidth(px: number): number {
  return WIDTHS.find((width) => width >= px * 2) ?? (WIDTHS.at(-1) as number);
}

/**
 * The image to show for an item at a level. Art often changes only every few levels, so a level
 * without its own image uses the closest lower level that has one; below the first, the lowest.
 */
export function artFile(map: ArtMap, key: string, level = 1): string | null {
  return atLevel(map.icons[key], level);
}

/** The entry for `level` in a by-level map: its own, else the closest lower, else the lowest. */
function atLevel(levels: Record<string, string> | undefined, level: number): string | null {
  if (!levels) return null;
  const available = Object.keys(levels)
    .map(Number)
    .sort((a, b) => a - b);
  const best = available.findLast((l) => l <= level) ?? available[0];
  return best === undefined ? null : (levels[best] ?? null);
}

/** The URL of an item's icon at a level, sized for `px` CSS pixels and served as WebP. */
export function iconUrl(map: ArtMap, key: string, level = 1, px = 48): string | null {
  const file = artFile(map, key, level);
  return file && `${FANKIT_CDN}${file}?width=${artWidth(px)}&format=webp`;
}
