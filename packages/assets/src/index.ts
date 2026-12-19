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

/** An art key: a game-data item key, or `resource-<name>` for a resource. */
export const ART_KEY = /^[a-z0-9]+(-[a-z0-9]+)*$/;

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

/**
 * The icon of an item at a level: its own, else the closest lower level's, else the lowest. Art
 * often changes only every few levels, so most levels have no icon of their own.
 */
export function artUrl(art: GameArtManifest, key: string, level = 1): string | null {
  const levels = art.icons[key];
  if (!levels) return null;
  const available = Object.keys(levels)
    .map(Number)
    .sort((a, b) => a - b);
  const best = available.findLast((l) => l <= level) ?? available[0];
  const file = best === undefined ? undefined : levels[best];
  return file ? `${GAME_ART_BASE}${file}` : null;
}

/** The art key for a resource, e.g. `darkElixir` → `resource-dark-elixir`. */
export function resourceArtKey(resource: string): string {
  return `resource-${resource.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}
