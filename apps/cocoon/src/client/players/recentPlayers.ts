import { createRecentStore } from "../recent";

export interface RecentPlayer {
  tag: string;
  name: string;
  townHallLevel: number;
}

function isRecentPlayer(value: unknown): value is RecentPlayer {
  const p = value as Partial<RecentPlayer> | null;
  return (
    typeof p?.tag === "string" && typeof p.name === "string" && typeof p.townHallLevel === "number"
  );
}

/** The players looked up most recently in this browser, newest first. */
export const useRecentPlayers = createRecentStore("cocoon:recent-players", isRecentPlayer);
