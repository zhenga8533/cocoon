/** One side's score in a Clan War League war. */
export interface LeagueSide {
  tag?: string | undefined;
  stars: number;
  destructionPercentage: number;
}

export interface LeagueWarScore {
  /** preparation, inWar or warEnded. */
  state: string;
  clan: LeagueSide;
  opponent: LeagueSide;
}

export interface LeagueStanding {
  tag: string;
  /** Stars won, with the bonus for each war won. */
  stars: number;
  wins: number;
  losses: number;
  ties: number;
  /** Wars started: under way or over. */
  played: number;
  /** The destruction of every war played, added up. */
  destruction: number;
}

/** A won league war is worth this many stars on top of the stars it took. */
export const LEAGUE_WIN_BONUS = 10;

/**
 * The group's table: stars (with a bonus per win) first, then destruction. Wars under way count
 * their stars so far, as in the game; only finished wars count as won or lost.
 */
export function leagueStandings(
  tags: readonly string[],
  wars: readonly LeagueWarScore[],
): LeagueStanding[] {
  const table = new Map<string, LeagueStanding>(
    tags.map((tag) => [
      tag,
      { tag, stars: 0, wins: 0, losses: 0, ties: 0, played: 0, destruction: 0 },
    ]),
  );
  for (const war of wars) {
    if (war.state !== "inWar" && war.state !== "warEnded") continue;
    for (const [side, other] of [
      [war.clan, war.opponent],
      [war.opponent, war.clan],
    ] as const) {
      const row = side.tag ? table.get(side.tag) : undefined;
      if (!row) continue;
      row.played += 1;
      row.stars += side.stars;
      row.destruction += side.destructionPercentage;
      if (war.state !== "warEnded") continue;
      const diff =
        side.stars - other.stars || side.destructionPercentage - other.destructionPercentage;
      if (diff > 0) {
        row.wins += 1;
        row.stars += LEAGUE_WIN_BONUS;
      } else if (diff < 0) row.losses += 1;
      else row.ties += 1;
    }
  }
  return [...table.values()].sort((a, b) => b.stars - a.stars || b.destruction - a.destruction);
}
