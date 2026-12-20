import { CocApiError, type CocClient, createCocClient } from "@cocoon/coc-api";
import { memberWarStats, normalizeTag, orientWar, parseApiTime } from "@cocoon/core";
import { type Context, Hono } from "hono";
import type { ClanHistoryResponse, RecordedLeague } from "../shared/history";
import { currentSession } from "./auth";
import { clanHistory, type StoredLeague } from "./clanHistory";
import { directory } from "./directory";
import { fail, upstreamFailure } from "./errors";
import { leagueSeason, leagueSummary } from "./league";

type Bindings = Env & { COC_API_TOKEN?: string };
type Ctx = Context<{ Bindings: Bindings }>;

/** Clans the scheduled job visits per run, kept small for the Workers CPU and request limits. */
const CLANS_PER_RUN = 6;
/** A war is looked at every half hour or so; a war's last half hour is all that can be missed. */
const WAR_INTERVAL_MS = 25 * 60 * 1000;
/** Raid weekends stay in the API for weeks after they end, so a daily look is enough. */
const RAID_INTERVAL_MS = 20 * 60 * 60 * 1000;
const RAID_SEASONS = 3;
/**
 * League wars fetched per run, across all the clans visited. Each war is fetched about twice a
 * season: once when it's drawn and once after it ends.
 */
const LEAGUE_WARS_PER_RUN = 20;

/** Clan War League is fought in the first part of each month; its group is asked for then. */
export const inLeagueWindow = (now: number) => new Date(now).getUTCDate() <= 14;

const client = (env: Bindings) =>
  env.COC_API_TOKEN
    ? createCocClient({ baseUrl: env.COC_API_BASE_URL, token: env.COC_API_TOKEN })
    : null;

/**
 * The scheduled job: visits the tracked clans that are due and records their current war (while
 * it is being fought or just over), their league season while Clan War League runs and, once a
 * day, their latest raid weekends.
 */
export async function recordHistory(
  env: Bindings,
  options: { client?: CocClient | null; now?: number } = {},
): Promise<{ clans: number; wars: number; leagueWars: number; raids: number }> {
  const api = options.client === undefined ? client(env) : options.client;
  const now = options.now ?? Date.now();
  const result = { clans: 0, wars: 0, leagueWars: 0, raids: 0 };
  if (!api) return result;
  const due = await directory(env).dueClans(CLANS_PER_RUN, WAR_INTERVAL_MS, RAID_INTERVAL_MS, now);
  for (const { tag, raidsDue } of due) {
    result.clans++;
    const store = clanHistory(env, tag);
    try {
      const war = await api.getCurrentWar(tag);
      await store.setWarLogPrivate(false);
      if (
        (war.state === "inWar" || war.state === "warEnded") &&
        (await store.recordWar(orientWar(war, tag), now))
      ) {
        result.wars++;
      }
    } catch (err) {
      if (err instanceof CocApiError && err.status === 403 && err.reason === "accessDenied") {
        await store.setWarLogPrivate(true);
      } else {
        console.error("History: war failed", tag, err);
      }
    }
    if (inLeagueWindow(now)) {
      result.leagueWars += await recordLeague(
        api,
        store,
        tag,
        LEAGUE_WARS_PER_RUN - result.leagueWars,
        now,
      );
    }
    if (!raidsDue) continue;
    try {
      result.raids += await store.recordRaids(await api.getRaidSeasons(tag, RAID_SEASONS), now);
    } catch (err) {
      console.error("History: raids failed", tag, err);
    }
  }
  return result;
}

/**
 * Records a clan's league group, noting the league on a new season, then up to `budget` of the
 * season's wars that are due. Answers how many wars it fetched.
 */
async function recordLeague(
  api: CocClient,
  store: ReturnType<typeof clanHistory>,
  tag: string,
  budget: number,
  now: number,
): Promise<number> {
  try {
    const group = await api.getLeagueGroup(tag);
    if (group.season && (await store.recordLeagueGroup(group, now))) {
      // Leagues change once a season ends, so the clan's league now is the one it's fought in.
      const clan = await api.getClan(tag).catch(() => null);
      if (clan?.warLeague) await store.setLeagueName(group.season, clan.warLeague.name);
    }
  } catch (err) {
    // Outside the league the group answers 404; with a private war log, perhaps 403.
    if (!(err instanceof CocApiError && (err.status === 404 || err.status === 403))) {
      console.error("History: league group failed", tag, err);
    }
  }
  let fetched = 0;
  for (const { season, warTag } of await store.leagueWarsDue(budget, now)) {
    fetched++;
    try {
      await store.recordLeagueWar(season, warTag, await api.getLeagueWar(warTag), now);
    } catch (err) {
      console.error("History: league war failed", tag, warTag, err);
    }
  }
  return fetched;
}

/** A clan's recorded history, as the page shows it. */
export async function loadHistory(
  env: Bindings,
  tag: string,
  now = Date.now(),
): Promise<ClanHistoryResponse> {
  const since = await directory(env).trackedSince(tag);
  if (since === null) {
    return {
      trackedSince: null,
      warLogPrivate: false,
      wars: [],
      members: [],
      raids: [],
      leagues: [],
    };
  }
  const store = clanHistory(env, tag);
  const [stored, leagues] = await Promise.all([store.history(), store.leagueSeasons(tag, now)]);
  // A war last seen being fought whose end has passed ended between two visits: its final half
  // hour is missing, but every attack it lacks can no longer be made.
  const wars = stored.wars.map((war) => {
    const end = parseApiTime(war.endTime);
    return war.state === "inWar" && end !== undefined && end <= now
      ? { ...war, state: "warEnded" }
      : war;
  });
  return {
    trackedSince: new Date(since).toISOString(),
    warLogPrivate: stored.warLogPrivate,
    wars: wars.map((war) => ({
      id: war.preparationStartTime ?? "",
      state: war.state,
      endTime: war.endTime,
      teamSize: war.teamSize,
      opponent: {
        tag: war.opponent?.tag,
        name: war.opponent?.name,
        badge: war.opponent?.badgeUrls?.small,
      },
      clan: {
        stars: war.clan?.stars ?? 0,
        destructionPercentage: war.clan?.destructionPercentage ?? 0,
      },
      opponentScore: {
        stars: war.opponent?.stars ?? 0,
        destructionPercentage: war.opponent?.destructionPercentage ?? 0,
      },
    })),
    members: memberWarStats(wars),
    raids: stored.raids.map((raid) => ({
      startTime: raid.startTime,
      endTime: raid.endTime,
      state: raid.state,
      capitalTotalLoot: raid.capitalTotalLoot,
      totalAttacks: raid.totalAttacks,
      raiders: raid.members.length,
      offensiveReward: raid.offensiveReward,
      defensiveReward: raid.defensiveReward,
    })),
    leagues,
  };
}

/** One recorded league season in full, or null if it wasn't recorded. */
export async function loadLeague(
  env: Bindings,
  tag: string,
  season: string,
  now = Date.now(),
): Promise<RecordedLeague | null> {
  // Wars hold loose objects, which the RPC types don't follow.
  const stored = (await clanHistory(env, tag).leagueSeason(season, now)) as StoredLeague | null;
  if (!stored) return null;
  const shaped = leagueSeason(stored.group, new Map(stored.wars), tag);
  // The group is last seen while the league runs, so a season can be over that it calls live.
  const { state } = leagueSummary(
    { ...stored.group, season },
    shaped.rounds.flatMap((round) => round.wars),
    tag,
  );
  return {
    ...(stored.league ? { league: stored.league } : {}),
    season: { ...shaped, state },
    members: memberWarStats(
      shaped.rounds.flatMap((round) => (round.ours ? [round.ours] : [])).reverse(),
    ),
  };
}

export const historyRoutes = new Hono<{ Bindings: Bindings }>();

historyRoutes.get("/:tag/history", async (c) => {
  const tag = normalizeTag(c.req.param("tag"));
  if (!tag) return fail("bad_request", "That isn't a valid clan tag.", 400);
  return c.json(await loadHistory(c.env, tag), 200, { "Cache-Control": "no-store" });
});

historyRoutes.get("/:tag/history/league/:season", async (c) => {
  const tag = normalizeTag(c.req.param("tag"));
  if (!tag) return fail("bad_request", "That isn't a valid clan tag.", 400);
  const season = c.req.param("season");
  if (!/^\d{4}-\d{2}$/.test(season)) return fail("bad_request", "That isn't a season.", 400);
  const league = await loadLeague(c.env, tag, season);
  if (!league) return fail("not_found", "That season wasn't recorded.", 404);
  return c.json(league, 200, { "Cache-Control": "no-store" });
});

/** A signed-in member starts recording their own clan. */
historyRoutes.post("/:tag/track", async (c: Ctx) => {
  if (c.req.header("Origin") !== new URL(c.req.url).origin) {
    return fail("forbidden", "Start recording from Cocoon itself.", 403);
  }
  const tag = normalizeTag(c.req.param("tag") ?? "");
  if (!tag) return fail("bad_request", "That isn't a valid clan tag.", 400);
  const session = await currentSession(c);
  if (!session) return fail("unauthorized", "Sign in to record your clan.", 401);
  const api = client(c.env);
  if (!api) return fail("not_configured", "Lookups aren't configured on this server.", 503);
  try {
    const player = await api.getPlayer(session.tag);
    if (player.clan?.tag !== tag) {
      return fail("forbidden", "Only the clan's own members can start recording it.", 403);
    }
  } catch (err) {
    return upstreamFailure(err, `track ${tag}`, "No player has that tag.");
  }
  await directory(c.env).trackClan(tag);
  return c.json(await loadHistory(c.env, tag), 200, { "Cache-Control": "no-store" });
});
