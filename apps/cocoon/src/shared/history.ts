import type { MemberWarStats } from "@cocoon/core";
import type { LeagueSeason } from "./league";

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

/** One recorded Clan War League season, in a line. */
export interface HistoryLeague {
  /** The month, e.g. "2026-12". */
  season: string;
  /** The league the clan fought it in, e.g. "Crystal League I", when known. */
  league?: string | undefined;
  /** preparation, inWar or ended. */
  state: string;
  /** The clan's place in its group (1 is first), or null if it isn't in the table. */
  rank: number | null;
  /** Clans in the group, and rounds in the season. */
  clans: number;
  rounds: number;
  /** League stars, with 10 for every win. */
  stars: number;
  wins: number;
  losses: number;
  ties: number;
  /** Wars played, and the mean destruction over them. */
  played: number;
  destruction: number;
}

/** What `/api/clans/:tag/history/league/:season` answers: one recorded season in full. */
export interface RecordedLeague {
  league?: string | undefined;
  season: LeagueSeason;
  /** Each member's league attacks over the season's finished days. */
  members: MemberWarStats[];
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
  /** Recorded Clan War League seasons, newest first. */
  leagues: HistoryLeague[];
}
