import { type CocClient, createCocClient } from "@cocoon/coc-api";
import { normalizeTag } from "@cocoon/core";
import { type Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import type { Account, AccountResponse } from "../shared/account";
import { directory, type Session } from "./directory";
import { fail, upstreamFailure } from "./errors";

type Bindings = Env & { COC_API_TOKEN?: string };
type Ctx = Context<{ Bindings: Bindings }>;

/** The session cookie: `__Host-` keeps it to this exact origin, over HTTPS, for every path. */
export const SESSION_COOKIE = "__Host-session";

/** Sign-in attempts allowed per window, from one address and for one player. */
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const ATTEMPTS_PER_ADDRESS = 10;
const ATTEMPTS_PER_PLAYER = 5;

const SignInBody = z.object({
  tag: z.string().max(20),
  token: z.string().trim().min(1).max(64),
});

const noStore = { "Cache-Control": "no-store" };

export type SignInResult =
  | { ok: true; account: Account; token: string; expiresAt: number }
  | { ok: false; response: Response };

/**
 * Checks a player's in-game API token with Supercell and, if it's theirs, starts a session. The
 * token itself is only passed on, never stored.
 */
export async function signIn(
  body: unknown,
  deps: {
    client: CocClient;
    directory: Pick<ReturnType<typeof directory>, "allowAttempt" | "createSession" | "trackClan">;
    address: string;
  },
): Promise<SignInResult> {
  const parsed = SignInBody.safeParse(body);
  const tag = parsed.success ? normalizeTag(parsed.data.tag) : null;
  if (!parsed.success || !tag) {
    return {
      ok: false,
      response: fail("bad_request", "Enter a player tag and an API token.", 400),
    };
  }
  const allowed =
    (await deps.directory.allowAttempt(
      `address:${deps.address}`,
      ATTEMPTS_PER_ADDRESS,
      ATTEMPT_WINDOW_MS,
    )) &&
    (await deps.directory.allowAttempt(`player:${tag}`, ATTEMPTS_PER_PLAYER, ATTEMPT_WINDOW_MS));
  if (!allowed) {
    return {
      ok: false,
      response: fail("rate_limited", "Too many sign-in attempts. Try again in a few minutes.", 429),
    };
  }
  try {
    if (!(await deps.client.verifyToken(tag, parsed.data.token))) {
      return {
        ok: false,
        response: fail(
          "invalid_token",
          "That token isn't this player's. Copy a fresh one from the game's settings.",
          401,
        ),
      };
    }
    const player = await deps.client.getPlayer(tag);
    const session = await deps.directory.createSession(player.tag, player.name);
    // Signing in starts recording the player's clan.
    if (player.clan) await deps.directory.trackClan(player.clan.tag);
    return { ok: true, account: { tag: player.tag, name: player.name }, ...session };
  } catch (err) {
    return {
      ok: false,
      response: upstreamFailure(err, `sign-in ${tag}`, "No player has that tag."),
    };
  }
}

/** Requests that change something must come from this site's own pages. */
export function sameOrigin(c: Ctx): boolean {
  return c.req.header("Origin") === new URL(c.req.url).origin;
}

const setSessionCookie = (c: Ctx, token: string, expiresAt: number) =>
  setCookie(c, SESSION_COOKIE, token, {
    path: "/",
    secure: true,
    httpOnly: true,
    sameSite: "Lax",
    expires: new Date(expiresAt),
  });

/** The signed-in player's session, or null. */
export async function currentSession(c: Ctx): Promise<Session | null> {
  const token = getCookie(c, SESSION_COOKIE);
  return token ? directory(c.env).session(token) : null;
}

export const authRoutes = new Hono<{ Bindings: Bindings }>();

authRoutes.post("/sign-in", async (c) => {
  if (!sameOrigin(c)) return fail("forbidden", "Sign in from Cocoon itself.", 403);
  if (!c.env.COC_API_TOKEN) {
    return fail("not_configured", "Sign-in isn't configured on this server.", 503);
  }
  const body: unknown = await c.req.json().catch(() => null);
  const result = await signIn(body, {
    client: createCocClient({ baseUrl: c.env.COC_API_BASE_URL, token: c.env.COC_API_TOKEN }),
    directory: directory(c.env),
    address: c.req.header("CF-Connecting-IP") ?? "unknown",
  });
  if (!result.ok) return result.response;
  setSessionCookie(c, result.token, result.expiresAt);
  return c.json({ account: result.account } satisfies AccountResponse, 200, noStore);
});

authRoutes.get("/me", async (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  const session = token ? await directory(c.env).session(token) : null;
  if (token && !session) deleteCookie(c, SESSION_COOKIE, { path: "/", secure: true });
  // A session renewed just now gets a cookie that lasts as long.
  if (token && session) setSessionCookie(c, token, session.expiresAt);
  const account = session ? { tag: session.tag, name: session.name } : null;
  return c.json({ account } satisfies AccountResponse, 200, noStore);
});

authRoutes.post("/sign-out", async (c) => {
  if (!sameOrigin(c)) return fail("forbidden", "Sign out from Cocoon itself.", 403);
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await directory(c.env).endSession(token);
  deleteCookie(c, SESSION_COOKIE, { path: "/", secure: true });
  return c.json({ account: null } satisfies AccountResponse, 200, noStore);
});
