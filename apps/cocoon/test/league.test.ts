import type { ClanWar, LeagueGroup } from "@cocoon/coc-api";
import { describe, expect, it } from "vitest";
import { leagueSeason, leagueWarTags } from "../src/worker/league";

const clan = (tag: string) => ({
  tag,
  name: tag,
  clanLevel: 10,
  members: [{ tag: `${tag}1`, name: "A", townHallLevel: 16 }],
});

const group: LeagueGroup = {
  state: "inWar",
  season: "2026-12",
  clans: [clan("#A"), clan("#B"), clan("#C"), clan("#D")],
  rounds: [{ warTags: ["#W1", "#W2"] }, { warTags: ["#W3", "#W4"] }, { warTags: ["#0", "#0"] }],
};

const side = (tag: string, stars: number) => ({
  tag,
  name: tag,
  stars,
  destructionPercentage: stars * 2,
  attacks: 1,
  members: [],
});

const war = (state: string, a: ReturnType<typeof side>, b: ReturnType<typeof side>): ClanWar => ({
  state,
  teamSize: 15,
  clan: a,
  opponent: b,
});

const wars = new Map<string, ClanWar>([
  ["#W1", war("warEnded", side("#A", 30), side("#B", 20))],
  ["#W2", war("warEnded", side("#C", 25), side("#D", 26))],
  ["#W3", war("inWar", side("#C", 5), side("#A", 7))],
  ["#W4", war("inWar", side("#B", 1), side("#D", 2))],
]);

describe("league season", () => {
  it("fetches each drawn war once", () => {
    expect(leagueWarTags(group)).toEqual(["#W1", "#W2", "#W3", "#W4"]);
  });

  it("scores every war and turns the clan's own wars its way", () => {
    const season = leagueSeason(group, wars, "#A");
    expect(season.clans[0]).toMatchObject({ tag: "#A", members: 1 });
    expect(season.rounds).toHaveLength(3);
    expect(season.rounds[0]?.wars.map((w) => w.warTag)).toEqual(["#W1", "#W2"]);
    expect(season.rounds[0]?.wars[1]).toMatchObject({ clan: { tag: "#C", stars: 25 } });
    expect(season.rounds[0]?.wars[1]?.clan).not.toHaveProperty("members");
    // Round 2 lists #A as the opponent; its own copy puts #A first.
    expect(season.rounds[1]?.ours).toMatchObject({
      warTag: "#W3",
      attacksPerMember: 1,
      clan: { tag: "#A", stars: 7 },
      opponent: { tag: "#C" },
    });
    expect(season.rounds[2]).toEqual({ wars: [], ours: null });
  });
});
