import { env, exports } from "cloudflare:workers";
import {
  type ClanWar,
  CocApiError,
  type CocClient,
  type LeagueGroup,
  type RaidSeason,
} from "@cocoon/coc-api";
import { orientWar } from "@cocoon/core";
import { describe, expect, it, vi } from "vitest";
import type { RecordedLeague } from "../src/shared/history";
import { SESSION_COOKIE } from "../src/worker/auth";
import { clanHistory } from "../src/worker/clanHistory";
import { directory } from "../src/worker/directory";
import { loadHistory, recordHistory } from "../src/worker/history";

const ORIGIN = "http://cocoon.test";
const call = (path: string, init: RequestInit = {}) =>
  exports.default.fetch(new Request(`${ORIGIN}${path}`, init));

const member = (tag: string, stars: number[]) => ({
  tag,
  name: `M${tag}`,
  townhallLevel: 17,
  mapPosition: 1,
  opponentAttacks: 0,
  attacks: stars.map((s, i) => ({
    attackerTag: tag,
    defenderTag: "#X",
    stars: s,
    destructionPercentage: s === 3 ? 100 : 60,
    order: i + 1,
  })),
});

const side = (tag: string, stars: number, members: ReturnType<typeof member>[] = []) => ({
  tag,
  name: `Clan ${tag}`,
  attacks: 0,
  stars,
  destructionPercentage: 80,
  members,
});

/** A war with `tag` on the opponent side, so recording must turn it around. */
const war = (tag: string, state: string, prep: string, end: string): ClanWar => ({
  state,
  teamSize: 5,
  attacksPerMember: 2,
  preparationStartTime: prep,
  startTime: prep,
  endTime: end,
  clan: side("#OPP", 10),
  opponent: side(tag, 12, [member("#A", [3, 3]), member("#B", [2])]),
});

const raid = (start: string): RaidSeason => ({
  state: "ended",
  startTime: start,
  endTime: start,
  capitalTotalLoot: 40_000,
  raidsCompleted: 3,
  totalAttacks: 30,
  enemyDistrictsDestroyed: 20,
  offensiveReward: 500,
  defensiveReward: 100,
  members: [
    {
      tag: "#A",
      name: "A",
      attacks: 6,
      attackLimit: 5,
      bonusAttackLimit: 1,
      capitalResourcesLooted: 20_000,
    },
  ],
  attackLog: [],
  defenseLog: [],
});

const fakeClient = (overrides: Partial<CocClient>) => overrides as unknown as CocClient;

describe("recordHistory", () => {
  it("records a tracked clan's war from its side, and its raid weekends", async () => {
    const tag = "#HIST1";
    const now = Date.UTC(2026, 11, 20, 12);
    await directory(env).trackClan(tag, now - 60_000);
    const client = fakeClient({
      getCurrentWar: vi.fn(async () =>
        war(tag, "warEnded", "20261218T120000.000Z", "20261220T110000.000Z"),
      ),
      getRaidSeasons: vi.fn(async () => [raid("20261211T070000.000Z")]),
    });
    const result = await recordHistory(env, { client, now });
    expect(result.wars).toBeGreaterThanOrEqual(1);

    const history = await loadHistory(env, tag, now);
    expect(history.trackedSince).toBe(new Date(now - 60_000).toISOString());
    expect(history.wars[0]).toMatchObject({
      id: "20261218T120000.000Z",
      opponent: { tag: "#OPP" },
      clan: { stars: 12 },
    });
    expect(history.members.map((m) => [m.tag, m.stars, m.attacks, m.available])).toEqual([
      ["#A", 6, 2, 2],
      ["#B", 2, 1, 2],
    ]);
    expect(history.raids[0]).toMatchObject({ capitalTotalLoot: 40_000, raiders: 1 });

    // Visited a moment ago, so the next run leaves it alone.
    const again = vi.fn(async () => war(tag, "inWar", "x", "y"));
    await recordHistory(env, { client: fakeClient({ getCurrentWar: again }), now: now + 1000 });
    expect(again).not.toHaveBeenCalledWith(tag);
  });

  it("never replaces a finished war with an earlier picture of it", async () => {
    const store = clanHistory(env, "#HIST2");
    const ended = war("#HIST2", "warEnded", "20261201T000000.000Z", "20261202T000000.000Z");
    expect(await store.recordWar(ended)).toBe(true);
    expect(await store.recordWar({ ...ended, state: "inWar" })).toBe(false);
    expect((await store.history()).wars[0]?.state).toBe("warEnded");
  });

  it("counts a war whose end passed between visits as finished", async () => {
    const tag = "#HIST3";
    await directory(env).trackClan(tag);
    await clanHistory(env, tag).recordWar(
      orientWar(war(tag, "inWar", "20261201T000000.000Z", "20261202T000000.000Z"), tag),
    );
    const before = await loadHistory(env, tag, Date.UTC(2026, 11, 1, 12));
    expect(before.members).toEqual([]);
    const after = await loadHistory(env, tag, Date.UTC(2026, 11, 3));
    expect(after.wars[0]?.state).toBe("warEnded");
    expect(after.members).toHaveLength(2);
  });

  it("notes a private war log", async () => {
    const tag = "#HIST4";
    const now = Date.UTC(2027, 0, 1);
    await directory(env).trackClan(tag, now - 60 * 60_000);
    const client = fakeClient({
      getCurrentWar: vi.fn(async () => {
        throw new CocApiError(403, "accessDenied", "private");
      }),
      getRaidSeasons: vi.fn(async () => []),
      getLeagueGroup: vi.fn(async () => {
        throw new CocApiError(404, "notFound", "not in a league");
      }),
    });
    await recordHistory(env, { client, now });
    expect((await loadHistory(env, tag, now)).warLogPrivate).toBe(true);
  });

  it("does nothing without an API token", async () => {
    expect(await recordHistory(env, { client: null })).toEqual({
      clans: 0,
      wars: 0,
      leagueWars: 0,
      raids: 0,
    });
  });
});

describe("league history", () => {
  const tag = "#2YLQ";
  const group = (state: string): LeagueGroup => ({
    state,
    season: "2026-12",
    clans: [
      { tag, name: "Ours", clanLevel: 20, members: [] },
      { tag: "#OPP", name: "Theirs", clanLevel: 20, members: [] },
    ],
    rounds: [{ warTags: ["#W1"] }, { warTags: ["#W2"] }],
  });
  /** A league war: one attack each, and the API doesn't always say so. */
  const leagueWar = (state: string, prep: string, end: string): ClanWar => {
    const { attacksPerMember: _, ...rest } = war(tag, state, prep, end);
    return rest;
  };

  it("records a season's group and wars, fetching each war only when there's news", async () => {
    const start = Date.UTC(2026, 11, 3, 12);
    await directory(env).trackClan(tag, start - 60 * 60_000);
    const wars: Record<string, ClanWar> = {
      "#W1": leagueWar("warEnded", "20261201T080000.000Z", "20261203T080000.000Z"),
      "#W2": leagueWar("preparation", "20261202T080000.000Z", "20261204T080000.000Z"),
    };
    const getLeagueWar = vi.fn(async (warTag: string) => wars[warTag] as ClanWar);
    const getClan = vi.fn(async () => ({ warLeague: { id: 1, name: "Crystal League I" } }));
    const client = fakeClient({
      getCurrentWar: vi.fn(async () => ({ state: "notInWar" }) as ClanWar),
      getRaidSeasons: vi.fn(async () => []),
      getLeagueGroup: vi.fn(async () => group("inWar")),
      getLeagueWar,
      getClan: getClan as unknown as CocClient["getClan"],
    });

    expect((await recordHistory(env, { client, now: start })).leagueWars).toBe(2);
    expect(getClan).toHaveBeenCalledTimes(1);
    let history = await loadHistory(env, tag, start);
    expect(history.leagues).toEqual([
      expect.objectContaining({
        season: "2026-12",
        league: "Crystal League I",
        state: "inWar",
        rank: 1,
        stars: 22,
        wins: 1,
        played: 1,
      }),
    ]);

    // A day on: the second war has ended, so it alone is fetched again.
    const later = start + 24 * 60 * 60_000;
    wars["#W2"] = leagueWar("warEnded", "20261202T080000.000Z", "20261204T080000.000Z");
    getLeagueWar.mockClear();
    await recordHistory(env, { client, now: later });
    expect(getLeagueWar.mock.calls).toEqual([["#W2"]]);
    expect(getClan).toHaveBeenCalledTimes(1);
    history = await loadHistory(env, tag, later);
    // The group still says the league runs, but every war of it is over.
    expect(history.leagues[0]).toMatchObject({ state: "ended", stars: 44, wins: 2 });

    const res = await call(`/api/clans/${encodeURIComponent(tag)}/history/league/2026-12`);
    expect(res.status).toBe(200);
    const season = (await res.json()) as RecordedLeague;
    expect(season.league).toBe("Crystal League I");
    expect(season.season.state).toBe("ended");
    expect(season.season.rounds[0]?.ours?.clan?.tag).toBe(tag);
    expect(season.members.map((m) => [m.tag, m.stars, m.attacks, m.available])).toEqual([
      ["#A", 6, 2, 2],
      ["#B", 4, 2, 2],
    ]);
  });

  it("leaves the league alone outside its days", async () => {
    const getLeagueGroup = vi.fn(async () => group("ended"));
    const now = Date.UTC(2026, 11, 20, 12);
    await directory(env).trackClan("#2YLR", now - 60 * 60_000);
    await recordHistory(env, {
      client: fakeClient({
        getCurrentWar: vi.fn(async () => ({ state: "notInWar" }) as ClanWar),
        getRaidSeasons: vi.fn(async () => []),
        getLeagueGroup,
      }),
      now,
    });
    expect(getLeagueGroup).not.toHaveBeenCalled();
  });

  it("answers 404 for a season that wasn't recorded, and 400 for a bad one", async () => {
    expect((await call("/api/clans/%239QQ9QQ/history/league/2026-11")).status).toBe(404);
    expect((await call("/api/clans/%239QQ9QQ/history/league/latest")).status).toBe(400);
  });
});

describe("history routes", () => {
  it("answers an empty history for a clan nobody records", async () => {
    const res = await call("/api/clans/%239QQ9QQ/history");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ trackedSince: null, wars: [], raids: [] });
  });

  it("rejects a bad tag", async () => {
    expect((await call("/api/clans/%21%21/history")).status).toBe(400);
  });

  it("asks for sign-in before recording a clan", async () => {
    const res = await call("/api/clans/%238LLGG/track", {
      method: "POST",
      headers: { Origin: ORIGIN },
    });
    expect(res.status).toBe(401);
  });

  it("refuses requests from other sites", async () => {
    const { token } = await directory(env).createSession("#2PP", "Chief");
    const res = await call("/api/clans/%238LLGG/track", {
      method: "POST",
      headers: { Origin: "https://evil.test", Cookie: `${SESSION_COOKIE}=${token}` },
    });
    expect(res.status).toBe(403);
  });
});
