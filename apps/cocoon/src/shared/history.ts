import type { MemberWarStats } from "@cocoon/core";

/** One recorded war, cut down to its score. Shared by the Worker and the client. */
export interface HistoryWar {
  /** The war's preparation start, which names it. */
  id: string;
  /** inWar or warEnded. */
  state: string;
  endTime?: string | undefined;
  teamSize?: number | undefined;
  opponent: { tag?: string | undefined; name?: string | undefined; badge?: string | undefined };
  clan: { stars: number; destructionPercentage: number };
  opponentScore: { stars: number; destructionPercentage: number };
}

/** One recorded raid weekend, cut down to its totals. */
export interface HistoryRaid {
  startTime: string;
  endTime: string;
  state: string;
  capitalTotalLoot: number;
  totalAttacks: number;
  raiders: number;
  offensiveReward: number;
  defensiveReward: number;
}

/** What `/api/clans/:tag/history` answers. */
export interface ClanHistoryResponse {
  /** When recording started (ISO time), or null when the clan isn't recorded. */
  trackedSince: string | null;
  warLogPrivate: boolean;
  wars: HistoryWar[];
  /** Each member's attacks over the recorded finished wars. */
  members: MemberWarStats[];
  raids: HistoryRaid[];
}
