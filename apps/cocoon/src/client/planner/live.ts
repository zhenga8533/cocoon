import { advanceVillage, exportTime, type FinishedUpgrade, type VillageExport } from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import { useEffect, useMemo, useState } from "react";
import type { SavedVillage } from "../villages";

/** How often an open plan catches up with the clock. */
const REFRESH_MS = 5 * 60_000;

/** When a saved village's timers were last true, in Unix seconds. */
export const villageTime = (saved: SavedVillage) =>
  exportTime(saved.village) ?? Math.floor(Date.parse(saved.savedAt) / 1000);

/**
 * Now, in Unix seconds, counted in whole minutes from `from`: a village saved moments ago keeps
 * its timers exactly as exported, and a plan doesn't shift with every second.
 */
export function minuteFrom(from: number, nowMs = Date.now()) {
  const now = Math.floor(nowMs / 1000);
  return from + Math.max(0, Math.floor((now - from) / 60) * 60);
}

/** The time, refreshed every few minutes and when the page comes back into view. */
export function useClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return now;
}

export interface LiveVillage {
  /** The village as it is now: timers run down, finished upgrades levelled up. */
  village: VillageExport;
  /** Upgrades that finished since the village was saved or last changed. */
  finished: FinishedUpgrade[];
  /** What `village` is stamped with, in Unix seconds. */
  now: number;
}

/** A saved village brought up to the present, for planning and tracking from now. */
export function useLiveVillage(bundle: GameDataBundle, saved: SavedVillage): LiveVillage {
  const clock = useClock();
  const { village, savedAt } = saved;
  // Not keyed on the whole saved village: a settings change shouldn't re-run the clock.
  return useMemo(() => {
    const from = exportTime(village) ?? Math.floor(Date.parse(savedAt) / 1000);
    const now = minuteFrom(from, clock);
    return { ...advanceVillage(bundle, village, from, now), now };
  }, [bundle, village, savedAt, clock]);
}

/** A saved village advanced to this minute, to change: tracked changes start from now. */
export const currentVillage = (bundle: GameDataBundle, saved: SavedVillage): VillageExport =>
  villageAt(bundle, saved, Date.now());

/** A saved village advanced to a moment, in ms since the epoch. */
export function villageAt(
  bundle: GameDataBundle,
  saved: SavedVillage,
  nowMs: number,
): VillageExport {
  const from = villageTime(saved);
  return advanceVillage(bundle, saved.village, from, minuteFrom(from, nowMs)).village;
}
