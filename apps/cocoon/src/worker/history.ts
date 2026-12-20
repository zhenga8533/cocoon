import { CocApiError, type CocClient, createCocClient } from "@cocoon/coc-api";
import { memberWarStats, normalizeTag, orientWar, parseApiTime } from "@cocoon/core";
import { type Context, Hono } from "hono";
import type { ClanHistoryResponse } from "../shared/history";
import { currentSession } from "./auth";
import { clanHistory } from "./clanHistory";
import { directory } from "./directory";
import { fail, upstreamFailure } from "./errors";

type Bindings = Env & { COC_API_TOKEN?: string };
type Ctx = Context<{ Bindings: Bindings }>;

/** Clans the scheduled job visits per run, kept small for the Workers CPU and request limits. */
const CLANS_PER_RUN = 6;
/** A war is looked at every half hour or so; a war's last half hour is all that can be missed. */
const WAR_INTERVAL_MS = 25 * 60 * 1000;
/** Raid weekends stay in the API for weeks after they end, so a daily look is enough. */
const RAID_INTERVAL_MS = 20 * 60 * 60 * 1000;
const RAID_SEASONS = 3;

const client = (env: Bindings) =>
  env.COC_API_TOKEN
    ? createCocClient({ baseUrl: env.COC_API_BASE_URL, token: env.COC_API_TOKEN })
    : null;

/**
 * The scheduled job: visits the tracked clans that are due and records their current war (while
 * it is being fought or just over) and, once a day, their latest raid weekends.
 */
export async function recordHistory(
  env: Bindings,
  options: { client?: CocClient | null; now?: number } = {},
): Promise<{ clans: number; wars: number; raids: number }> {
  const api = options.client === undefined ? client(env) : options.client;
  const now = options.now ?? Date.now();
  const result = { clans: 0, wars: 0, raids: 0 };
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
    if (!raidsDue) continue;
    try {
      result.raids += await store.recordRaids(await api.getRaidSeasons(tag, RAID_SEASONS), now);
    } catch (err) {
      console.error("History: raids failed", tag, err);
    }
  }
  return result;
}

/** A clan's recorded history, as the page shows it. */
export async function loadHistory(
  env: Bindings,
  tag: string,
  now = Date.now(),
): Promise<ClanHistoryResponse> {
  const since = await directory(env).trackedSince(tag);
  if (since === null) {
    return { trackedSince: null, warLogPrivate: false, wars: [], members: [], raids: [] };
  }
  const stored = await clanHistory(env, tag).history();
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
  };
}

export const historyRoutes = new Hono<{ Bindings: Bindings }>();

historyRoutes.get("/:tag/history", async (c) => {
  const tag = normalizeTag(c.req.param("tag"));
  if (!tag) return fail("bad_request", "That isn't a valid clan tag.", 400);
  return c.json(await loadHistory(c.env, tag), 200, { "Cache-Control": "no-store" });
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
