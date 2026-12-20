import { CocApiError, type CocClient, createCocClient } from "@cocoon/coc-api";
import { normalizeTag } from "@cocoon/core";
import { type Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ZodError } from "zod";
import type { ApiError, ApiErrorCode } from "../shared/api";
import { leagueSeason, leagueWarTags, NOT_IN_LEAGUE } from "./league";

/** COC_API_TOKEN is a secret, so it may not be set (locally, or before the first deploy). */
type Bindings = Env & { COC_API_TOKEN?: string };
type Ctx = Context<{ Bindings: Bindings }>;

/** How long lookups are cached at the edge. The game updates profiles every few minutes. */
const PLAYER_CACHE_SECONDS = 120;
const CLAN_CACHE_SECONDS = 120;
const CLAN_SEARCH_CACHE_SECONDS = 600;
/** Wars change with every attack; the log only when a war ends. */
const WAR_CACHE_SECONDS = 60;
const WAR_LOG_CACHE_SECONDS = 600;
const PRIVATE_WAR_LOG = "This clan's war log is private.";
/** A league group fans out to every war in it, so it's held a little longer. */
const LEAGUE_CACHE_SECONDS = 120;
/** Raid totals move with every attack over the weekend, slowly. */
const RAID_CACHE_SECONDS = 300;
/** Raid weekends to show: about two months. */
const RAID_SEASONS = 8;

const app = new Hono<{ Bindings: Bindings }>().basePath("/api");

const fail = (error: ApiErrorCode, message: string, status: ContentfulStatusCode) =>
  Response.json({ error, message } satisfies ApiError, { status });

app.get("/health", (c) => c.json({ ok: true }));

app.get("/players/:tag", async (c) => {
  const tag = normalizeTag(c.req.param("tag"));
  if (!tag) return fail("bad_request", "That isn't a valid player tag.", 400);
  return cachedLookup(c, `/api/players/${encodeURIComponent(tag)}`, PLAYER_CACHE_SECONDS, {
    load: (client) => client.getPlayer(tag),
    notFound: "No player has that tag.",
  });
});

app.get("/clans/:tag", async (c) => {
  const tag = normalizeTag(c.req.param("tag"));
  if (!tag) return fail("bad_request", "That isn't a valid clan tag.", 400);
  return cachedLookup(c, `/api/clans/${encodeURIComponent(tag)}`, CLAN_CACHE_SECONDS, {
    load: (client) => client.getClan(tag),
    notFound: "No clan has that tag.",
  });
});

app.get("/clans/:tag/war", async (c) => {
  const tag = normalizeTag(c.req.param("tag"));
  if (!tag) return fail("bad_request", "That isn't a valid clan tag.", 400);
  return cachedLookup(c, `/api/clans/${encodeURIComponent(tag)}/war`, WAR_CACHE_SECONDS, {
    load: (client) => client.getCurrentWar(tag),
    notFound: "No clan has that tag.",
    accessDenied: PRIVATE_WAR_LOG,
  });
});

app.get("/clans/:tag/warlog", async (c) => {
  const tag = normalizeTag(c.req.param("tag"));
  if (!tag) return fail("bad_request", "That isn't a valid clan tag.", 400);
  return cachedLookup(c, `/api/clans/${encodeURIComponent(tag)}/warlog`, WAR_LOG_CACHE_SECONDS, {
    load: (client) => client.getWarLog(tag),
    notFound: "No clan has that tag.",
    accessDenied: PRIVATE_WAR_LOG,
  });
});

app.get("/clans/:tag/cwl", async (c) => {
  const tag = normalizeTag(c.req.param("tag"));
  if (!tag) return fail("bad_request", "That isn't a valid clan tag.", 400);
  return cachedLookup(c, `/api/clans/${encodeURIComponent(tag)}/cwl`, LEAGUE_CACHE_SECONDS, {
    load: async (client) => {
      let group: Awaited<ReturnType<CocClient["getLeagueGroup"]>>;
      try {
        group = await client.getLeagueGroup(tag);
      } catch (err) {
        // Outside the league the group answers 404: an answer, not a failure.
        if (err instanceof CocApiError && err.status === 404) return NOT_IN_LEAGUE;
        throw err;
      }
      const wars = await Promise.all(
        leagueWarTags(group).map(
          async (warTag) => [warTag, await client.getLeagueWar(warTag)] as const,
        ),
      );
      return leagueSeason(group, new Map(wars), tag);
    },
    notFound: "No clan has that tag.",
    accessDenied: PRIVATE_WAR_LOG,
  });
});

app.get("/clans/:tag/raids", async (c) => {
  const tag = normalizeTag(c.req.param("tag"));
  if (!tag) return fail("bad_request", "That isn't a valid clan tag.", 400);
  return cachedLookup(c, `/api/clans/${encodeURIComponent(tag)}/raids`, RAID_CACHE_SECONDS, {
    load: (client) => client.getRaidSeasons(tag, RAID_SEASONS),
    notFound: "No clan has that tag.",
  });
});

app.get("/clans", async (c) => {
  const name = (c.req.query("name") ?? "").trim();
  if (name.length < 3) {
    return fail("bad_request", "Search with at least three letters of the clan's name.", 400);
  }
  const key = `/api/clans?name=${encodeURIComponent(name.toLowerCase())}`;
  return cachedLookup(c, key, CLAN_SEARCH_CACHE_SECONDS, {
    load: (client) => client.searchClans(name),
    notFound: "No clans have that name.",
  });
});

app.notFound(() => fail("not_found", "No such API route.", 404));

/**
 * Answers from the edge cache, or from the official API and then caches it. The key is the
 * normalised request, so "#2pp" and "2PP" share an entry and spare the API's rate limit.
 */
async function cachedLookup(
  c: Ctx,
  path: string,
  seconds: number,
  {
    load,
    notFound,
    accessDenied,
  }: {
    load: (client: CocClient) => Promise<unknown>;
    notFound: string;
    /** What a 403 "accessDenied" means here, when the data can be private. */
    accessDenied?: string;
  },
): Promise<Response> {
  if (!c.env.COC_API_TOKEN) {
    return fail("not_configured", "Lookups aren't configured on this server.", 503);
  }
  const cache = caches.default;
  const cacheKey = new Request(new URL(path, c.req.url));
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const client = createCocClient({ baseUrl: c.env.COC_API_BASE_URL, token: c.env.COC_API_TOKEN });
  let body: unknown;
  try {
    body = await load(client);
  } catch (err) {
    return upstreamFailure(err, path, notFound, accessDenied);
  }
  const response = Response.json(body, {
    headers: { "Cache-Control": `public, max-age=${seconds}` },
  });
  c.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

function upstreamFailure(
  err: unknown,
  path: string,
  notFound: string,
  accessDenied?: string,
): Response {
  if (err instanceof CocApiError) {
    // A bad key or IP answers "accessDenied.invalidIp"; only plain "accessDenied" means private.
    if (err.status === 403 && accessDenied && err.reason === "accessDenied") {
      return fail("private", accessDenied, 403);
    }
    if (err.status === 404) return fail("not_found", notFound, 404);
    if (err.status === 429) return fail("rate_limited", "Too many lookups; try again soon.", 503);
    if (err.status === 503) return fail("maintenance", "Clash of Clans is in maintenance.", 503);
  }
  if (err instanceof ZodError) {
    console.error("Unexpected response shape", path, err.issues);
  } else {
    console.error("Lookup failed", path, err);
  }
  return fail("upstream_error", "The Clash of Clans API couldn't be reached.", 502);
}

export default app;
