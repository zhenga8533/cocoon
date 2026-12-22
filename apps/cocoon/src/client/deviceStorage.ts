import { create } from "zustand";
import { createJSONStorage, type StateStorage } from "zustand/middleware";

/** The stores whose last save to this browser failed, by storage key: its storage is full or off. */
export const useUnsaved = create<{ keys: readonly string[]; dismissed: boolean }>(() => ({
  keys: [],
  dismissed: false,
}));

/** What each key held when this tab last read or wrote it, to tell when another tab changed it. */
const seen = new Map<string, string | null>();

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const storage: StateStorage = {
  getItem(key) {
    const value = read(key);
    seen.set(key, value);
    return value;
  },
  setItem(key, value) {
    const { keys } = useUnsaved.getState();
    try {
      localStorage.setItem(key, value);
      seen.set(key, value);
      if (keys.includes(key)) useUnsaved.setState({ keys: keys.filter((k) => k !== key) });
    } catch (err) {
      // The change stays in memory for this visit; the player is told it won't outlast it.
      console.warn("Couldn't save on this device", key, err);
      if (!keys.includes(key)) useUnsaved.setState({ keys: [...keys, key], dismissed: false });
    }
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing was stored.
    }
  },
};

/** This browser's storage for a persisted store, which reports failed saves instead of throwing. */
export const deviceStorage = createJSONStorage(() => storage);

interface PersistedStore {
  persist: { rehydrate(): Promise<void> | void; getOptions(): { name?: string } };
}

/**
 * Keeps a persisted store in step with other open tabs: what they save is read back here, so
 * this tab's next save doesn't put its older copy over theirs.
 */
export function followOtherTabs(store: PersistedStore): void {
  const key = store.persist.getOptions().name;
  if (!key) return;
  const catchUp = () => {
    const value = read(key);
    if (value !== null && value !== seen.get(key)) void store.persist.rehydrate();
  };
  window.addEventListener("storage", (event) => {
    if (event.key === key) catchUp();
  });
  // A page the browser had frozen can have missed those events.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") catchUp();
  });
}
