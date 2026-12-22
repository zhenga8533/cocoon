import { normalizeTag } from "@cocoon/core";
import { useQueries } from "@tanstack/react-query";
import { useEffect } from "react";
import { z } from "zod";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { fetchPlayer } from "./api";
import { deviceStorage, followOtherTabs } from "./deviceStorage";
import { type SavedVillage, useVillages } from "./villages";

const Names = z.record(z.string().max(20), z.string().min(1).max(100));

interface VillageNamesState {
  /** Player names by tag. */
  names: Record<string, string>;
  remember(tag: string, name: string): void;
}

/**
 * The player names behind saved villages, which their exports leave out. Kept beside the villages
 * rather than in them, so learning a name isn't a change to sync.
 */
export const useVillageNames = create<VillageNamesState>()(
  persist(
    (set) => ({
      names: {},
      remember: (tag, name) =>
        set((state) =>
          state.names[tag] === name ? state : { names: { ...state.names, [tag]: name } },
        ),
    }),
    {
      name: "cocoon:village-names",
      version: 1,
      storage: deviceStorage,
      partialize: ({ names }) => ({ names }),
      merge(persisted, current) {
        const parsed = Names.safeParse((persisted as { names?: unknown } | undefined)?.names);
        return parsed.success ? { ...current, names: parsed.data } : current;
      },
    },
  ),
);

followOtherTabs(useVillageNames);

type Labelled = Pick<SavedVillage, "id" | "label">;

/** What to call a saved village: its own label, or its player's name once known. */
export function useVillageLabel(): (saved: Labelled) => string {
  const names = useVillageNames((state) => state.names);
  return (saved) => (saved.label === saved.id ? (names[saved.id] ?? saved.label) : saved.label);
}

/** Looks up the player names of saved villages that only have a tag, once each. */
export function useVillageNameLookup() {
  const villages = useVillages((state) => state.villages);
  const names = useVillageNames((state) => state.names);
  const remember = useVillageNames((state) => state.remember);
  const unnamed = Object.values(villages)
    .filter((v) => v.label === v.id && !names[v.id] && normalizeTag(v.id) === v.id)
    .map((v) => v.id);
  const found = useQueries({
    queries: unnamed.map((tag) => ({
      queryKey: ["player", tag],
      queryFn: () => fetchPlayer(tag),
      retry: false,
      staleTime: Number.POSITIVE_INFINITY,
    })),
    combine: (results) => results.flatMap((r) => (r.data ? [r.data] : [])),
  });
  useEffect(() => {
    for (const { tag, name } of found) remember(tag, name);
  }, [found, remember]);
}
