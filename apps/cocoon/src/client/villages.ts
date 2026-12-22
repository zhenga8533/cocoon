import { mergeSynced, VillageExport } from "@cocoon/core";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { VillageSync } from "../shared/villages";
import { deviceStorage, followOtherTabs } from "./deviceStorage";
import { PlanSettings } from "./planner/settings";

export interface SavedVillage {
  /** Player tag from the export, or a stand-in when the export has none. */
  id: string;
  label: string;
  savedAt: string;
  /** When it last changed here or on another device, in ms since the epoch; synced by it. */
  updatedAt: number;
  village: VillageExport;
  /** The player's plan choices: target Town Hall, builders, boosts and income. */
  settings?: PlanSettings | undefined;
}

interface VillageState {
  villages: Record<string, SavedVillage>;
  /** Villages removed here, by id, with when, so the removal reaches the player's other devices. */
  removed: Record<string, number>;
  currentId: string | null;
  /** The account these were last synced with, by tag. */
  syncedTo: string | null;
  /** Saves an export under its tag; one without a tag under `id`, or as a new village. */
  save(village: VillageExport, label?: string, id?: string): string;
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
  /** Takes in the account's villages, merged with this device's by newest change. */
  applySync(remote: VillageSync): void;
  /**
   * Readies this device to sync with an account. Removals made under another account, or none,
   * are forgotten: they were never meant for this one's villages.
   */
  startSync(tag: string): void;
}

/** How many tracked changes can be undone. */
const UNDO_LIMIT = 20;

/**
 * When a change to a village happens, in ms since the epoch: now, but always after its last
 * change or removal, which another device whose clock runs ahead may have dated later.
 */
export const changeTime = (
  state: Pick<VillageState, "villages" | "removed">,
  id: string,
  now = Date.now(),
) => Math.max(now, (state.villages[id]?.updatedAt ?? 0) + 1, (state.removed[id] ?? 0) + 1);

const STORAGE_KEY = "cocoon:villages";

/** Saved villages, kept in this browser and, once signed in, synced to the player's account. */
export const useVillages = create<VillageState>()(
  persist(
    (set) => ({
      villages: {},
      removed: {},
      currentId: null,
      syncedTo: null,
      history: {},
      save(village, label, replaceId) {
        const id = village.tag ?? replaceId ?? newUntaggedId();
        set((state) => ({
          villages: {
            ...state.villages,
            [id]: {
              id,
              label:
                label ??
                (village.tag ? id : (state.villages[id]?.label ?? untaggedLabel(state.villages))),
              savedAt: new Date().toISOString(),
              updatedAt: changeTime(state, id),
              village,
              // Keep the plan settings chosen before, when re-importing the same village.
              ...(state.villages[id]?.settings ? { settings: state.villages[id].settings } : {}),
            },
          },
          removed: withoutKey(state.removed, id),
          currentId: id,
          // A fresh import starts a fresh history.
          history: { ...state.history, [id]: [] },
        }));
        return id;
      },
      select: (currentId) => set({ currentId }),
      remove: (id) =>
        set((state) => {
          if (!state.villages[id]) return state;
          const villages = withoutKey(state.villages, id);
          const remaining = Object.keys(villages);
          return {
            villages,
            removed: { ...state.removed, [id]: changeTime(state, id) },
            currentId: state.currentId === id ? (remaining[0] ?? null) : state.currentId,
          };
        }),
      updateVillage: (id, village) =>
        set((state) => {
          const saved = state.villages[id];
          if (!saved) return state;
          return {
            villages: {
              ...state.villages,
              [id]: { ...saved, village, updatedAt: changeTime(state, id) },
            },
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
            villages: {
              ...state.villages,
              [id]: { ...saved, village: previous, updatedAt: changeTime(state, id) },
            },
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
          return {
            villages: {
              ...state.villages,
              [id]: { ...saved, settings: parsed.data, updatedAt: changeTime(state, id) },
            },
          };
        }),
      startSync: (tag) =>
        set((state) => (state.syncedTo === tag ? state : { syncedTo: tag, removed: {} })),
      applySync: (remote) =>
        set((state) => {
          const merged = mergeSynced(
            { items: state.villages, removed: state.removed },
            {
              items: Object.fromEntries(remote.villages.map((v) => [v.id, v as SavedVillage])),
              removed: remote.removed,
            },
          );
          const same =
            Object.keys(merged.items).length === Object.keys(state.villages).length &&
            Object.values(merged.items).every((v) => state.villages[v.id] === v) &&
            JSON.stringify(merged.removed) === JSON.stringify(state.removed);
          if (same) return state;
          // Undo steps belong to the copy they were made on.
          const history = Object.fromEntries(
            Object.entries(state.history).filter(
              ([id]) => merged.items[id] && merged.items[id] === state.villages[id],
            ),
          );
          // None picked stays that way, unless these are the first villages here.
          const picked = state.currentId !== null || Object.keys(state.villages).length === 0;
          const currentId =
            state.currentId && merged.items[state.currentId]
              ? state.currentId
              : picked
                ? (Object.keys(merged.items)[0] ?? null)
                : null;
          return { villages: merged.items, removed: merged.removed, history, currentId };
        }),
    }),
    {
      name: STORAGE_KEY,
      version: 2,
      storage: deviceStorage,
      partialize: ({ villages, removed, currentId, syncedTo }) => ({
        villages,
        removed,
        currentId,
        syncedTo,
      }),
      // Version 1 kept a builder count beside the village; merge moves it into the settings.
      migrate(persisted) {
        return persisted;
      },
      // Stored data may come from an older version of the app: keep only villages that still
      // parse, and only settings that still parse.
      merge(persisted, current) {
        const stored = (persisted ?? {}) as {
          villages?: Record<string, SavedVillage & { builders?: number }>;
          removed?: Record<string, unknown>;
          currentId?: string | null;
          syncedTo?: unknown;
        };
        const villages: Record<string, SavedVillage> = {};
        for (const [id, saved] of Object.entries(stored.villages ?? {})) {
          // Read back after another tab's change: what it left alone stays as it is here.
          const ours = current.villages[id];
          if (ours && ours.updatedAt === saved?.updatedAt) {
            villages[id] = ours;
            continue;
          }
          const parsed = VillageExport.safeParse(saved?.village);
          if (!parsed.success) continue;
          const { builders, settings, ...rest } = saved;
          const parsedSettings = PlanSettings.safeParse({
            ...(builders ? { builders } : {}),
            ...settings,
          });
          villages[id] = {
            ...rest,
            // Saved before sync existed: it last changed when it was saved, as far as we know.
            updatedAt:
              typeof rest.updatedAt === "number" ? rest.updatedAt : Date.parse(rest.savedAt) || 0,
            village: parsed.data,
            ...(parsedSettings.success ? { settings: parsedSettings.data } : {}),
          };
        }
        // Each open tab keeps the village it's on.
        const currentId =
          [current.currentId, stored.currentId].find((id) => id && villages[id]) ?? null;
        const removed: Record<string, number> = {};
        for (const [id, at] of Object.entries(stored.removed ?? {})) {
          if (typeof at === "number") removed[id] = at;
        }
        const syncedTo = typeof stored.syncedTo === "string" ? stored.syncedTo : null;
        // Undo steps belong to the copy they were made on.
        const history = Object.fromEntries(
          Object.entries(current.history).filter(([id]) => villages[id] === current.villages[id]),
        );
        return { ...current, villages, removed, currentId, syncedTo, history };
      },
    },
  ),
);

followOtherTabs(useVillages);

/** Exports without a tag are saved under one of these, which no player tag can be. */
const UNTAGGED = "#VILLAGE";
export const isUntagged = (id: string) => id.startsWith(UNTAGGED);

/** Random, so two devices' untagged villages don't pass for one when they sync. */
const newUntaggedId = () => `${UNTAGGED}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

function untaggedLabel(villages: Record<string, SavedVillage>): string {
  const labels = new Set(Object.values(villages).map((v) => v.label));
  let n = 1;
  while (labels.has(`Village ${n}`)) n++;
  return `Village ${n}`;
}

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _dropped, ...rest } = record;
  return rest;
}

/** This device's villages as they are synced. */
export const syncPayload = (state: Pick<VillageState, "villages" | "removed">): VillageSync => ({
  villages: Object.values(state.villages).map(({ settings, ...rest }) => ({
    ...rest,
    ...(settings ? { settings } : {}),
  })),
  removed: state.removed,
});

export const useCurrentVillage = () =>
  useVillages((state) => (state.currentId ? state.villages[state.currentId] : undefined));

/** A saved village's id in URLs: its tag without the `#`. */
export const villageSlug = (id: string) => id.replace(/^#/, "");

/** The saved village id for a URL slug. */
export const villageIdFromSlug = (slug: string) => `#${slug}`;
