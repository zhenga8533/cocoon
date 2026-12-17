import { VillageExport } from "@cocoon/core";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface SavedVillage {
  /** Player tag from the export, or a stand-in when the export has none. */
  id: string;
  label: string;
  savedAt: string;
  village: VillageExport;
  /** Builder count chosen by the player, when it differs from the village's huts. */
  builders?: number;
}

interface VillageState {
  villages: Record<string, SavedVillage>;
  currentId: string | null;
  save(village: VillageExport, label?: string): string;
  select(id: string | null): void;
  remove(id: string): void;
  setBuilders(id: string, builders: number | undefined): void;
}

const STORAGE_KEY = "cocoon:villages";

/** Saved villages, kept in this browser only. */
export const useVillages = create<VillageState>()(
  persist(
    (set) => ({
      villages: {},
      currentId: null,
      save(village, label) {
        const id = village.tag ?? "#VILLAGE";
        set((state) => ({
          villages: {
            ...state.villages,
            [id]: {
              id,
              label: label ?? id,
              savedAt: new Date().toISOString(),
              village,
              // Keep a builder count chosen before, when re-importing the same village.
              ...(state.villages[id]?.builders ? { builders: state.villages[id].builders } : {}),
            },
          },
          currentId: id,
        }));
        return id;
      },
      select: (currentId) => set({ currentId }),
      remove: (id) =>
        set((state) => {
          const { [id]: _removed, ...villages } = state.villages;
          const remaining = Object.keys(villages);
          return {
            villages,
            currentId: state.currentId === id ? (remaining[0] ?? null) : state.currentId,
          };
        }),
      setBuilders: (id, builders) =>
        set((state) => {
          const saved = state.villages[id];
          if (!saved) return state;
          const { builders: _old, ...rest } = saved;
          return {
            villages: { ...state.villages, [id]: builders ? { ...rest, builders } : rest },
          };
        }),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ villages, currentId }) => ({ villages, currentId }),
      // Stored data may come from an older version of the app: keep only villages that still parse.
      merge(persisted, current) {
        const stored = (persisted ?? {}) as Partial<Pick<VillageState, "villages" | "currentId">>;
        const villages: Record<string, SavedVillage> = {};
        for (const [id, saved] of Object.entries(stored.villages ?? {})) {
          const parsed = VillageExport.safeParse(saved?.village);
          if (parsed.success) villages[id] = { ...saved, village: parsed.data };
        }
        const currentId = stored.currentId && villages[stored.currentId] ? stored.currentId : null;
        return { ...current, villages, currentId };
      },
    },
  ),
);

export const useCurrentVillage = () =>
  useVillages((state) => (state.currentId ? state.villages[state.currentId] : undefined));
