import { create } from "zustand";
import { persist } from "zustand/middleware";
import { deviceStorage, followOtherTabs } from "./deviceStorage";

/** How many lookups each list remembers. */
const LIMIT = 6;

export interface RecentState<T> {
  items: T[];
  remember(item: T): void;
  clear(): void;
}

/**
 * A short list of things looked up in this browser, newest first, kept in localStorage under
 * `name`. Entries are told apart by tag, and checked with `isValid` when read back.
 */
export function createRecentStore<T extends { tag: string }>(
  name: string,
  isValid: (value: unknown) => value is T,
) {
  const store = create<RecentState<T>>()(
    persist(
      (set) => ({
        items: [],
        remember: (item) =>
          set((state) => ({
            items: [item, ...state.items.filter((i) => i.tag !== item.tag)].slice(0, LIMIT),
          })),
        clear: () => set({ items: [] }),
      }),
      {
        name,
        version: 1,
        storage: deviceStorage,
        partialize: (state) => ({ items: state.items }),
        merge: (persisted, current) => {
          // The first recent-players list stored its entries as `players`.
          const saved = persisted as { items?: unknown; players?: unknown } | undefined;
          const items = saved?.items ?? saved?.players;
          return {
            ...current,
            items: Array.isArray(items) ? items.filter(isValid).slice(0, LIMIT) : [],
          };
        },
      },
    ),
  );
  followOtherTabs(store);
  return store;
}
