import { z } from "zod";

/** Clash of Clans on the App Store. */
export const APP_STORE_ID = 529479190;
export const APP_STORE_LOOKUP = `https://itunes.apple.com/lookup?id=${APP_STORE_ID}&country=us`;

const Lookup = z.object({
  results: z
    .array(z.object({ version: z.string().regex(/^\d+(\.\d+)*$/) }))
    .min(1, "the App Store doesn't list the game"),
});

/** The app's current version from an App Store lookup answer. */
export function storeVersion(lookup: unknown): string {
  return (Lookup.parse(lookup).results[0] as { version: string }).version;
}

/**
 * Whether the store has a newer app than the data was taken for. Data without a recorded app
 * version counts as out of date, so its first check asks for an update.
 */
export function isOutdated(dataVersion: string | undefined, store: string): boolean {
  if (!dataVersion) return true;
  const parts = (version: string) => version.split(".").map(Number);
  const [a, b] = [parts(dataVersion), parts(store)];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (b[i] ?? 0) - (a[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}
