import type { GameDataBundle } from "@cocoon/game-data";
import { useQuery } from "@tanstack/react-query";

/**
 * The game data bundle, loaded on first use as its own chunk (it's large). It is validated in CI,
 * so it isn't parsed again here.
 */
export function useGameData() {
  return useQuery({
    queryKey: ["game-data"],
    queryFn: async () =>
      (await import("@cocoon/game-data/data/game-data.json")).default as GameDataBundle,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });
}
