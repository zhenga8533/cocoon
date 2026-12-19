import { artUrl, GAME_ART_BASE, GameArtManifest } from "@cocoon/assets";
import { useQuery } from "@tanstack/react-query";

/**
 * The icons drawn from the game files at build time (`/game/icons.json`), or null when the build
 * has none (local development without `pnpm icons:extract`).
 */
export async function loadArt(): Promise<GameArtManifest | null> {
  try {
    const response = await fetch(`${GAME_ART_BASE}icons.json`);
    if (!response.ok) return null;
    const parsed = GameArtManifest.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The icon manifest, once loaded; null while loading or when there is none. */
export function useArt() {
  return (
    useQuery({
      queryKey: ["art"],
      queryFn: loadArt,
      staleTime: Number.POSITIVE_INFINITY,
      gcTime: Number.POSITIVE_INFINITY,
      retry: false,
    }).data ?? null
  );
}

/** The URL of an item's icon at a level, once the icons have loaded. */
export function useIconUrl(artKey: string, level?: number): string | null {
  const art = useArt();
  return art ? artUrl(art, artKey, level) : null;
}
