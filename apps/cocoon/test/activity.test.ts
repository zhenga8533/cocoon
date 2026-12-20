import { env, exports } from "cloudflare:workers";
import type { Clan, ClanWar, CocClient, Player } from "@cocoon/coc-api";
import { describe, expect, it, vi } from "vitest";
import type { ClanActivityResponse } from "../src/shared/activity";
import { directory } from "../src/worker/directory";
import { loadActivity, recordHistory } from "../src/worker/history";

const MINUTE = 60_000;

const member = (tag: string, donations: number) => ({
  tag,
  name: `M${tag}`,
  role: "member",
  townHallLevel: 16,
  expLevel: 200,
  trophies: 5000,
  clanRank: 1,
  donations,
  donationsReceived: 10,
});

const clanOf = (tag: string, members: ReturnType<typeof member>[]) =>
  ({ tag, name: "Watched", clanLevel: 20, members: members.length, memberList: members }) as Clan;

const player = (tag: string, gamesPoints: number): Player =>
  ({
    tag,
    name: `M${tag}`,
    expLevel: 200,
    townHallLevel: 16,
    trophies: 5000,
    bestTrophies: 5500,
    attackWins: 10,
    warStars: 900,
    donations: 0,
    donationsReceived: 10,
    clanCapitalContributions: 1000,
    role: "member",
    labels: [],
    achievements: [{ name: "Games Champion", stars: 3, value: gamesPoints, target: 100_000 }],
    heroes: [],
    heroEquipment: [],
    troops: [],
    spells: [],
  }) as unknown as Player;

const fakeClient = (members: () => ReturnType<typeof member>[], tag: string) =>
  ({
    getCurrentWar: vi.fn(async () => ({ state: "notInWar" }) as ClanWar),
    getClan: vi.fn(async () => clanOf(tag, members())),
    getRaidSeasons: vi.fn(async () => []),
    getPlayer: vi.fn(async (playerTag: string) => player(playerTag, 20_000)),
  }) as unknown as CocClient & { getPlayer: ReturnType<typeof vi.fn> };

describe("clan activity", () => {
  it("records members, sees who played, and notes who left", async () => {
    const tag = "#ACT1";
    const start = Date.UTC(2026, 11, 20, 12);
    await directory(env).trackClan(tag, start - 60 * MINUTE);
    let members = [member("#A", 0), member("#B", 0)];
    const client = fakeClient(() => members, tag);

    const first = await recordHistory(env, { client, now: start });
    expect(first).toMatchObject({ clans: 1, members: 2, profiles: 2 });
    let activity = await loadActivity(env, tag, start);
    expect(activity.members.map((m) => [m.tag, m.activeAt, m.donations])).toEqual([
      ["#A", null, 0],
      ["#B", null, 0],
    ]);

    // Half an hour on, #A has donated: they played. Profiles aren't due again yet.
    members = [member("#A", 25), member("#B", 0)];
    const later = start + 30 * MINUTE;
    expect(await recordHistory(env, { client, now: later })).toMatchObject({ profiles: 0 });
    activity = await loadActivity(env, tag, later);
    expect(activity.members.find((m) => m.tag === "#A")?.activeAt).toBe(
      new Date(later).toISOString(),
    );
    expect(activity.members.find((m) => m.tag === "#B")?.activeAt).toBeNull();

    // #B leaves.
    members = [member("#A", 25)];
    const last = start + 60 * MINUTE;
    await recordHistory(env, { client, now: last });
    activity = await loadActivity(env, tag, last);
    expect(activity.members.map((m) => m.tag)).toEqual(["#A"]);
    expect(activity.left).toEqual([
      { tag: "#B", name: "M#B", leftAt: new Date(last).toISOString() },
    ]);
  });

  it("counts Clan Games points from a look before the games", async () => {
    const tag = "#ACT2";
    const before = Date.UTC(2026, 11, 21, 12);
    await directory(env).trackClan(tag, before - 60 * MINUTE);
    let points = 20_000;
    const client = fakeClient(() => [member("#C", 0)], tag);
    client.getPlayer.mockImplementation(async (playerTag: string) => player(playerTag, points));
    await recordHistory(env, { client, now: before });
    points = 23_500;
    const during = Date.UTC(2026, 11, 24, 12);
    await recordHistory(env, { client, now: during });
    const activity = await loadActivity(env, tag, during);
    expect(activity.games).toEqual({ month: "2026-12", running: true });
    expect(activity.members[0]?.clanGames).toBe(3500);
  });

  it("stops calling the API when the run's calls are spent", async () => {
    const tag = "#ACT3";
    const now = Date.UTC(2026, 11, 20, 12);
    await directory(env).trackClan(tag, now - 60 * MINUTE);
    const client = fakeClient(() => [member("#D", 0), member("#E", 0)], tag);
    // The war, the member list and the raid weekends first; one call is left for a profile.
    const result = await recordHistory(env, { client, now, calls: 4 });
    expect(result).toMatchObject({ members: 2, profiles: 1 });
    expect(client.getPlayer).toHaveBeenCalledTimes(1);
  });

  it("answers an empty activity for a clan nobody records", async () => {
    const res = await exports.default.fetch(
      new Request("http://cocoon.test/api/clans/%239QQ9QQ/activity"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ClanActivityResponse;
    expect(body).toMatchObject({ trackedSince: null, members: [], left: [] });
  });
});
