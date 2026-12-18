import { type ArtMap, iconUrl } from "@cocoon/assets";
import { useQuery } from "@tanstack/react-query";

/**
 * Which Fan Kit image to show for each item (packages/assets/data/fankit.json), or null if it
 * couldn't be loaded; icons then show their placeholders. It's a separate chunk, loaded once.
 */
export async function loadArt(): Promise<ArtMap | null> {
  try {
    return (await import("@cocoon/assets/data/fankit.json")).default as ArtMap;
  } catch {
    return null;
  }
}

/** The art map, once loaded. */
export function useArt() {
  return useQuery({
    queryKey: ["art"],
    queryFn: loadArt,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    retry: false,
  }).data;
}

/** The URL of an item's icon at a level, sized for `px` CSS pixels, once the map has loaded. */
export function useIconUrl(artKey: string, level?: number, px?: number): string | null {
  const art = useArt();
  return art ? iconUrl(art, artKey, level, px) : null;
}
