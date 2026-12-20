import { createRecentStore } from "../recent";

export interface RecentClan {
  tag: string;
  name: string;
  clanLevel: number;
  /** The small badge image from the official API, if it has one. */
  badge?: string;
}

function isRecentClan(value: unknown): value is RecentClan {
  const c = value as Partial<RecentClan> | null;
  return (
    typeof c?.tag === "string" &&
    typeof c.name === "string" &&
    typeof c.clanLevel === "number" &&
    (c.badge === undefined || typeof c.badge === "string")
  );
}

/** The clans looked up most recently in this browser, newest first. */
export const useRecentClans = createRecentStore("cocoon:recent-clans", isRecentClan);
