import type { ClanWar, LeagueGroup, WarClan } from "@cocoon/coc-api";
import { orientWar } from "@cocoon/core";
import type { LeagueSeason, LeagueWarSide } from "../shared/league";

/** A round not drawn yet lists its wars under this tag. */
export const UNDRAWN = "#0";

export const NOT_IN_LEAGUE: LeagueSeason = { state: "notInWar", clans: [], rounds: [] };

/** The war tags to fetch: every drawn war of every round, once. */
export function leagueWarTags(group: LeagueGroup): string[] {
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
        wars: drawn.map(({ warTag, war }) => ({
          warTag,
          state: war.state,
          clan: score(war.clan),
          opponent: score(war.opponent),
        })),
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

function score(side: WarClan | undefined): LeagueWarSide {
  return {
    tag: side?.tag,
    name: side?.name,
    stars: side?.stars ?? 0,
    destructionPercentage: side?.destructionPercentage ?? 0,
    attacks: side?.attacks ?? 0,
  };
}
