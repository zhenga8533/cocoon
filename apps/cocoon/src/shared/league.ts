import type { ClanWar, LeagueClan } from "@cocoon/coc-api";

/** One side's score in a league war, without its lineup. */
export interface LeagueWarSide {
  tag?: string | undefined;
  name?: string | undefined;
  stars: number;
  destructionPercentage: number;
  attacks: number;
}

/** A league war's score: enough to rank the group. */
export interface LeagueWarScore {
  warTag: string;
  state: string;
  clan: LeagueWarSide;
  opponent: LeagueWarSide;
}

export interface LeagueRound {
  /** Every war of the round that's been drawn, the clan's own among them. */
  wars: LeagueWarScore[];
  /** The clan's own war in full, with the clan as `clan`; null until the round is drawn. */
  ours: (ClanWar & { warTag: string }) | null;
}

/**
 * What `/api/clans/:tag/cwl` answers: the clan's Clan War League group, each round's scores and
 * its own wars. Outside the league only `state` ("notInWar") says anything.
 */
export interface LeagueSeason {
  /** notInWar, preparation, inWar or ended. */
  state: string;
  season?: string | null | undefined;
  clans: (Omit<LeagueClan, "members"> & { members: number })[];
  rounds: LeagueRound[];
}
