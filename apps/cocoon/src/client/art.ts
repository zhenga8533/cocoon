import { type AssetManifest, iconUrl, ManifestFile } from "@cocoon/assets";
import { useQuery } from "@tanstack/react-query";

/** Where the Worker serves game art (see packages/assets and src/worker/art.ts). */
const ART_BASE = "/art";

/**
 * The game art manifest, or null when there's no art: the bucket isn't set up yet, or the
 * manifest couldn't be loaded. Icons then show their placeholders; nothing here is an error.
 */
export async function fetchArtManifest(): Promise<AssetManifest | null> {
  try {
    const res = await fetch(`${ART_BASE}/manifest.json`);
    if (!res.ok || !res.headers.get("Content-Type")?.includes("json")) return null;
    const parsed = ManifestFile.safeParse(await res.json());
    if (!parsed.success) {
      console.warn("Ignoring an invalid art manifest", parsed.error.issues);
      return null;
    }
    return { baseUrl: ART_BASE, icons: parsed.data.icons };
  } catch {
    return null;
  }
}

/** Loads the art manifest once per visit. */
export function useArt() {
  return useQuery({
    queryKey: ["art-manifest"],
    queryFn: fetchArtManifest,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    retry: false,
  }).data;
}

/** The URL of an item's icon at a level, once the manifest has loaded and has art for it. */
export function useIconUrl(artKey: string, level?: number): string | null {
  const manifest = useArt();
  return manifest ? iconUrl(manifest, artKey, level) : null;
}
