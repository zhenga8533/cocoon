/** One current member's activity, as Cocoon has seen it. Shared by the Worker and the client. */
export interface MemberActivity {
  tag: string;
  name: string;
  /** member, admin (elder), coLeader or leader. */
  role?: string | undefined;
  townHallLevel?: number | undefined;
  /** When Cocoon first saw them in the clan (ISO time). */
  firstSeen: string;
  /** The last look at which some counter had risen (ISO time); null if none has yet. */
  activeAt: string | null;
  /** This season's donations, as last seen. */
  donations: number;
  received: number;
  /** The season before, when Cocoon saw it end. */
  lastSeason: { donations: number; received: number } | null;
  /** Points in the Clan Games named by `games`; null when there's no look from before them. */
  clanGames: number | null;
  /** Capital Gold contributed since `capital.from` (at most 30 days back). */
  capital: { gold: number; from: string } | null;
}

/** What `/api/clans/:tag/activity` answers. */
export interface ClanActivityResponse {
  /** When recording started (ISO time), or null when the clan isn't recorded. */
  trackedSince: string | null;
  /** The latest Clan Games to have started ("2026-12"), and whether they're still on. */
  games: { month: string; running: boolean };
  members: MemberActivity[];
  /** Members who left in the last 30 days, most recent first. */
  left: { tag: string; name: string; leftAt: string }[];
}
