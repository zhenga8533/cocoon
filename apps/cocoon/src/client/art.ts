import { type Art, type ArtMap, artUrl, GAME_ART_BASE, GameArtManifest } from "@cocoon/assets";
import { useQuery } from "@tanstack/react-query";

/**
 * The icons drawn from the game files at build time (`/game/icons.json`), or null when the build
 * has none (local development without `pnpm icons:extract`).
 */
async function loadGameArt(): Promise<GameArtManifest | null> {
  try {
    const response = await fetch(`${GAME_ART_BASE}icons.json`);
    if (!response.ok) return null;
    const parsed = GameArtManifest.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Fan Kit art for items the game files don't cover yet (packages/assets/data/fankit.json). */
async function loadFankit(): Promise<ArtMap | null> {
  try {
    return (await import("@cocoon/assets/data/fankit.json")).default as ArtMap;
  } catch {
    return null;
  }
}

/** Both art sources, loaded once. Either may be null; icons then fall back. */
export async function loadArt(): Promise<Art> {
  const [game, fankit] = await Promise.all([loadGameArt(), loadFankit()]);
  return { game, fankit };
}

/** The art sources, once loaded. */
export function useArt() {
  return useQuery({
    queryKey: ["art"],
    queryFn: loadArt,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    retry: false,
  }).data;
}

/** The URL of an item's icon at a level, sized for `px` CSS pixels, once art has loaded. */
export function useIconUrl(artKey: string, level?: number, px?: number): string | null {
  const art = useArt();
  return art ? artUrl(art, artKey, level, px) : null;
}
