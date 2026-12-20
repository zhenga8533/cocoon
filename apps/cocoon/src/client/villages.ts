import { VillageExport } from "@cocoon/core";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { PlanSettings } from "./planner/settings";

export interface SavedVillage {
  /** Player tag from the export, or a stand-in when the export has none. */
  id: string;
  label: string;
  savedAt: string;
  village: VillageExport;
  /** The player's plan choices: target Town Hall, builders, boosts and income. */
  settings?: PlanSettings;
}

interface VillageState {
  villages: Record<string, SavedVillage>;
  currentId: string | null;
  save(village: VillageExport, label?: string): string;
  select(id: string | null): void;
  remove(id: string): void;
  /** Merges changes into a village's settings; an `undefined` value clears that setting. */
  updateSettings(id: string, changes: Partial<PlanSettings>): void;
  /** Replaces a village's export with a tracked change, keeping the old one to undo. */
  updateVillage(id: string, village: VillageExport): void;
  /** Puts back the export from before the last tracked change. */
  undo(id: string): void;
  /** Exports before each tracked change, newest last; kept for this visit only. */
  history: Record<string, VillageExport[]>;
}

/** How many tracked changes can be undone. */
const UNDO_LIMIT = 20;

const STORAGE_KEY = "cocoon:villages";

/** Saved villages, kept in this browser only. */
export const useVillages = create<VillageState>()(
  persist(
    (set) => ({
      villages: {},
      currentId: null,
      history: {},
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
              // Keep the plan settings chosen before, when re-importing the same village.
              ...(state.villages[id]?.settings ? { settings: state.villages[id].settings } : {}),
            },
          },
          currentId: id,
          // A fresh import starts a fresh history.
          history: { ...state.history, [id]: [] },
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
      updateVillage: (id, village) =>
        set((state) => {
          const saved = state.villages[id];
          if (!saved) return state;
          return {
            villages: { ...state.villages, [id]: { ...saved, village } },
            history: {
              ...state.history,
              [id]: [...(state.history[id] ?? []), saved.village].slice(-UNDO_LIMIT),
            },
          };
        }),
      undo: (id) =>
        set((state) => {
          const saved = state.villages[id];
          const past = state.history[id] ?? [];
          const previous = past.at(-1);
          if (!saved || !previous) return state;
          return {
            villages: { ...state.villages, [id]: { ...saved, village: previous } },
            history: { ...state.history, [id]: past.slice(0, -1) },
          };
        }),
      updateSettings: (id, changes) =>
        set((state) => {
          const saved = state.villages[id];
          if (!saved) return state;
          const merged: Record<string, unknown> = { ...saved.settings, ...changes };
          for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key];
          const parsed = PlanSettings.safeParse(merged);
          if (!parsed.success) return state;
          return { villages: { ...state.villages, [id]: { ...saved, settings: parsed.data } } };
        }),
    }),
    {
      name: STORAGE_KEY,
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ villages, currentId }) => ({ villages, currentId }),
      // Version 1 kept a builder count beside the village; merge moves it into the settings.
      migrate(persisted) {
        return persisted;
      },
      // Stored data may come from an older version of the app: keep only villages that still
      // parse, and only settings that still parse.
      merge(persisted, current) {
        const stored = (persisted ?? {}) as {
          villages?: Record<string, SavedVillage & { builders?: number }>;
          currentId?: string | null;
        };
        const villages: Record<string, SavedVillage> = {};
        for (const [id, saved] of Object.entries(stored.villages ?? {})) {
          const parsed = VillageExport.safeParse(saved?.village);
          if (!parsed.success) continue;
          const { builders, settings, ...rest } = saved;
          const parsedSettings = PlanSettings.safeParse({
            ...(builders ? { builders } : {}),
            ...settings,
          });
          villages[id] = {
            ...rest,
            village: parsed.data,
            ...(parsedSettings.success ? { settings: parsedSettings.data } : {}),
          };
        }
        const currentId = stored.currentId && villages[stored.currentId] ? stored.currentId : null;
        return { ...current, villages, currentId };
      },
    },
  ),
);

export const useCurrentVillage = () =>
  useVillages((state) => (state.currentId ? state.villages[state.currentId] : undefined));

/** A saved village's id in URLs: its tag without the `#`. */
export const villageSlug = (id: string) => id.replace(/^#/, "");

/** The saved village id for a URL slug. */
export const villageIdFromSlug = (slug: string) => `#${slug}`;
