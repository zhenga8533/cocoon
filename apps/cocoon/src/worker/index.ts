import { CocApiError, createCocClient, type Player } from "@cocoon/coc-api";
import { normalizeTag } from "@cocoon/core";
import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ZodError } from "zod";
import type { ApiError, ApiErrorCode } from "../shared/api";
import { serveArt } from "./art";

/** COC_API_TOKEN is a secret and ART an R2 bucket that may not exist yet: both are optional. */
type Bindings = Env & { COC_API_TOKEN?: string; ART?: R2Bucket };

/** How long player lookups are cached at the edge. The game updates profiles every few minutes. */
const PLAYER_CACHE_SECONDS = 120;

const app = new Hono<{ Bindings: Bindings }>().basePath("/api");

const fail = (error: ApiErrorCode, message: string, status: ContentfulStatusCode) =>
  Response.json({ error, message } satisfies ApiError, { status });

app.get("/health", (c) => c.json({ ok: true }));

app.get("/players/:tag", async (c) => {
  const tag = normalizeTag(c.req.param("tag"));
  if (!tag) return fail("bad_request", "That isn't a valid player tag.", 400);
  if (!c.env.COC_API_TOKEN) {
    return fail("not_configured", "Player lookup isn't configured on this server.", 503);
  }

  // Cache by normalised tag, so "#2pp" and "2PP" share an entry and spare the API's rate limit.
  const cache = caches.default;
  const cacheKey = new Request(new URL(`/api/players/${encodeURIComponent(tag)}`, c.req.url));
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const client = createCocClient({ baseUrl: c.env.COC_API_BASE_URL, token: c.env.COC_API_TOKEN });
  let player: Player;
  try {
    player = await client.getPlayer(tag);
  } catch (err) {
    return upstreamFailure(err);
  }

  const response = Response.json(player, {
    headers: { "Cache-Control": `public, max-age=${PLAYER_CACHE_SECONDS}` },
  });
  c.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
});

app.notFound(() => fail("not_found", "No such API route.", 404));

function upstreamFailure(err: unknown): Response {
  if (err instanceof CocApiError) {
    if (err.status === 404) return fail("not_found", "No player has that tag.", 404);
    if (err.status === 429) return fail("rate_limited", "Too many lookups; try again soon.", 503);
    if (err.status === 503) return fail("maintenance", "Clash of Clans is in maintenance.", 503);
  }
  if (err instanceof ZodError) {
    console.error("Unexpected player response shape", err.issues);
  } else {
    console.error("Player lookup failed", err);
  }
  return fail("upstream_error", "The Clash of Clans API couldn't be reached.", 502);
}

export default {
  fetch(request, env, ctx) {
    if (new URL(request.url).pathname.startsWith("/art/")) return serveArt(request, env.ART);
    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Bindings>;
