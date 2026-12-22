import { type Context, Hono } from "hono";
import { MAX_SYNCED_VILLAGES, VillageSync } from "../shared/villages";
import { account } from "./account";
import { currentSession, sameOrigin } from "./auth";
import { fail } from "./errors";

type Ctx = Context<{ Bindings: Env }>;

/** Biggest sync request taken: two dozen villages with room to spare. */
const MAX_BODY_BYTES = 4 * 1024 * 1024;

/** The signed-in player's saved villages, kept in step across their devices. */
export const villageRoutes = new Hono<{ Bindings: Env }>();

villageRoutes.get("/", async (c: Ctx) => {
  const session = await currentSession(c);
  if (!session) return fail("unauthorized", "Sign in to sync your villages.", 401);
  return c.json(await account(c.env, session.tag).villages(), 200, {
    "Cache-Control": "no-store",
  });
});

/** Merges this device's villages into the account's and answers the merge. */
villageRoutes.post("/sync", async (c: Ctx) => {
  if (!sameOrigin(c)) return fail("forbidden", "Sync from Cocoon itself.", 403);
  const session = await currentSession(c);
  if (!session) return fail("unauthorized", "Sign in to sync your villages.", 401);
  const tooBig = () => fail("bad_request", "Those villages are too big to sync.", 413);
  if (Number(c.req.header("Content-Length")) > MAX_BODY_BYTES) return tooBig();
  const text = await c.req.text();
  if (text.length > MAX_BODY_BYTES) return tooBig();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail("bad_request", "That sync request isn't valid JSON.", 400);
  }
  const parsed = VillageSync.safeParse(json);
  if (!parsed.success) return fail("bad_request", "Those villages couldn't be read.", 400);
  const merged = await account(c.env, session.tag).sync(parsed.data);
  if (!merged) {
    return fail("bad_request", `You can sync up to ${MAX_SYNCED_VILLAGES} villages.`, 400);
  }
  return c.json(merged, 200, { "Cache-Control": "no-store" });
});
