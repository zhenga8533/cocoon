import type { ClanWar, LeagueGroup, WarClan } from "@cocoon/coc-api";
import { leagueStandings, orientWar, parseApiTime } from "@cocoon/core";
import type { HistoryLeague } from "../shared/history";
import type { LeagueSeason, LeagueWarScore, LeagueWarSide } from "../shared/league";

/** A round not drawn yet lists its wars under this tag. */
export const UNDRAWN = "#0";

export const NOT_IN_LEAGUE: LeagueSeason = { state: "notInWar", clans: [], rounds: [] };

/** The war tags to fetch: every drawn war of every round, once. */
export function leagueWarTags(group: Pick<LeagueGroup, "rounds">): string[] {
  return [...new Set(group.rounds.flatMap((round) => round.warTags))].filter(
    (tag) => tag !== UNDRAWN,
  );
}

/**
 * Shapes a league group and its wars for the page: the clans without their rosters, every war's
 * score, and the clan's own war in each round in full.
 */
export function leagueSeason(
  group: LeagueGroup,
  wars: ReadonlyMap<string, ClanWar>,
  clanTag: string,
): LeagueSeason {
  return {
    state: group.state,
    season: group.season,
    clans: group.clans.map(({ members, ...clan }) => ({ ...clan, members: members.length })),
    rounds: group.rounds.map((round) => {
      const drawn = round.warTags.flatMap((warTag) => {
        const war = wars.get(warTag);
        return war ? [{ warTag, war }] : [];
      });
      const own = drawn.find(
        ({ war }) => war.clan?.tag === clanTag || war.opponent?.tag === clanTag,
      );
      return {
        wars: drawn.map(({ warTag, war }) => leagueWarScore(warTag, war)),
        ours: own
          ? {
              ...orientWar(own.war, clanTag),
              // League wars give each member one attack, and don't always say so.
              attacksPerMember: own.war.attacksPerMember ?? 1,
              warTag: own.warTag,
            }
          : null,
      };
    }),
  };
}

/** A league war's score, without its lineups. */
export function leagueWarScore(warTag: string, war: ClanWar): LeagueWarScore {
  return { warTag, state: war.state, clan: score(war.clan), opponent: score(war.opponent) };
}

/**
 * A recorded war's state as of `now`: one last seen being fought whose end has passed ended
 * between two looks, and every attack it lacks can no longer be made.
 */
export function settledState(state: string, endTime: string | undefined, now: number): string {
  const end = parseApiTime(endTime);
  return state === "inWar" && end !== undefined && end <= now ? "warEnded" : state;
}

/**
 * A recorded season in a line: where the clan finished (or stands) in its group. `wars` are the
 * scores of every recorded war of the group, settled.
 */
export function leagueSummary(
  group: Pick<LeagueGroup, "state" | "clans" | "rounds"> & { season: string },
  wars: readonly LeagueWarScore[],
  clanTag: string,
  league?: string,
): HistoryLeague {
  const table = leagueStandings(
    group.clans.map((c) => c.tag),
    wars,
  );
  const index = table.findIndex((row) => row.tag === clanTag);
  const row = table[index];
  const drawn = leagueWarTags(group).length;
  const allOver =
    group.rounds.length > 0 &&
    group.rounds.every((round) => round.warTags.every((tag) => tag !== UNDRAWN)) &&
    wars.length === drawn &&
    wars.every((war) => war.state === "warEnded");
  return {
    season: group.season,
    ...(league ? { league } : {}),
    state: group.state === "ended" || allOver ? "ended" : group.state,
    rank: row ? index + 1 : null,
    clans: table.length,
    rounds: group.rounds.length,
    stars: row?.stars ?? 0,
    wins: row?.wins ?? 0,
    losses: row?.losses ?? 0,
    ties: row?.ties ?? 0,
    played: row?.played ?? 0,
    destruction: row?.played ? row.destruction / row.played : 0,
  };
}

function score(side: WarClan | undefined): LeagueWarSide {
  return {
    tag: side?.tag,
    name: side?.name,
    stars: side?.stars ?? 0,
    destructionPercentage: side?.destructionPercentage ?? 0,
    attacks: side?.attacks ?? 0,
  };
}
