import type { GameDataBundle } from "@cocoon/game-data";
import { useQuery } from "@tanstack/react-query";

const GAME_DATA_KEY = ["game-data"] as const;

/**
 * The game data bundle, loaded on first use as its own chunk (it's large). It is validated in CI,
 * so it isn't parsed again here.
 */
export function useGameData() {
  return useQuery({
    queryKey: GAME_DATA_KEY,
    queryFn: async () =>
      (await import("@cocoon/game-data/data/game-data.json")).default as GameDataBundle,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });
}

/** The game data if a page has already loaded it, without loading it here. */
export function useLoadedGameData() {
  return useQuery({
    queryKey: GAME_DATA_KEY,
    queryFn: (): GameDataBundle => {
      throw new Error("game data is loaded by useGameData");
    },
    enabled: false,
  }).data;
}
