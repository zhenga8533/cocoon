import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { create } from "zustand";
import { useAccount } from "./account";
import { ApiRequestError, syncVillages } from "./api";
import { syncPayload, useVillages } from "./villages";

export interface SyncStatus {
  state: "off" | "syncing" | "synced" | "error";
  /** When the last sync finished, in ms since the epoch. */
  syncedAt?: number;
  message?: string;
}

export const useSyncStatus = create<SyncStatus>(() => ({ state: "off" }));

/** How long after a change to wait for more before syncing. */
const SETTLE_MS = 1500;

/** What a sync would send, in brief: each village's id and change time, and the removals. */
const signature = (state: ReturnType<typeof useVillages.getState>) =>
  JSON.stringify([
    Object.values(state.villages)
      .map((v) => `${v.id}@${v.updatedAt}`)
      .sort(),
    Object.entries(state.removed).sort(),
  ]);

/**
 * Keeps the saved villages in step with the signed-in player's account: syncs once signed in,
 * shortly after each change, and when the page comes back into view.
 */
export function useVillageSync() {
  const tag = useAccount().data?.tag;
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!tag) {
      useSyncStatus.setState({ state: "off" }, true);
      return;
    }
    let stopped = false;
    let running = false;
    let again = false;
    let synced: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const schedule = (delay = SETTLE_MS) => {
      clearTimeout(timer);
      timer = setTimeout(run, delay);
    };

    async function run() {
      if (running) {
        again = true;
        return;
      }
      const state = useVillages.getState();
      if (signature(state) === synced) return;
      running = true;
      useSyncStatus.setState({ state: "syncing" });
      try {
        const merged = await syncVillages(syncPayload(state));
        if (stopped) return;
        useVillages.getState().applySync(merged);
        synced = signature(useVillages.getState());
        useSyncStatus.setState({ state: "synced", syncedAt: Date.now() }, true);
      } catch (err) {
        if (stopped) return;
        const message = err instanceof Error ? err.message : String(err);
        useSyncStatus.setState({ state: "error", message }, true);
        // The session ended elsewhere: show the player as signed out.
        if (err instanceof ApiRequestError && err.status === 401) {
          void queryClient.invalidateQueries({ queryKey: ["account"] });
        }
      } finally {
        running = false;
        if (again && !stopped) {
          again = false;
          schedule();
        }
      }
    }

    useVillages.getState().startSync(tag);
    void run();
    const unsubscribe = useVillages.subscribe(() => schedule());
    // Another device may have changed something while this page was hidden.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      synced = null;
      schedule(0);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [tag, queryClient]);
}
