import { CocApiError, type CocClient, createCocClient } from "@cocoon/coc-api";
import { normalizeTag } from "@cocoon/core";
import { type Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ZodError } from "zod";
import type { ApiError, ApiErrorCode } from "../shared/api";

/** COC_API_TOKEN is a secret, so it may not be set (locally, or before the first deploy). */
type Bindings = Env & { COC_API_TOKEN?: string };
type Ctx = Context<{ Bindings: Bindings }>;

/** How long lookups are cached at the edge. The game updates profiles every few minutes. */
const PLAYER_CACHE_SECONDS = 120;
const CLAN_CACHE_SECONDS = 120;
const CLAN_SEARCH_CACHE_SECONDS = 600;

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
  { load, notFound }: { load: (client: CocClient) => Promise<unknown>; notFound: string },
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
    return upstreamFailure(err, notFound, path);
  }
  const response = Response.json(body, {
    headers: { "Cache-Control": `public, max-age=${seconds}` },
  });
  c.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

function upstreamFailure(err: unknown, notFound: string, path: string): Response {
  if (err instanceof CocApiError) {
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
