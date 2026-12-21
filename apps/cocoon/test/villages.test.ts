import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { SyncedVillage, VillageSync } from "../src/shared/villages";
import { account } from "../src/worker/account";
import { SESSION_COOKIE } from "../src/worker/auth";
import { directory } from "../src/worker/directory";

const ORIGIN = "http://cocoon.test";
const call = (path: string, init: RequestInit = {}) =>
  exports.default.fetch(new Request(`${ORIGIN}${path}`, init));

const village = (id: string, updatedAt: number, label = id): SyncedVillage => ({
  id,
  label,
  savedAt: "2026-12-01T00:00:00.000Z",
  updatedAt,
  village: {
    tag: id,
    buildings: [{ data: 1000001, lvl: 17 }],
    traps: [],
    units: [],
    siege_machines: [],
    spells: [],
    heroes: [],
    pets: [],
    equipment: [],
    guardians: [],
    buildings2: [],
    traps2: [],
    units2: [],
    heroes2: [],
    helpers: [],
  },
});

async function signedIn(tag: string) {
  const { token } = await directory(env).createSession(tag, "Chief");
  return { Cookie: `${SESSION_COOKIE}=${token}`, Origin: ORIGIN };
}

const sync = (headers: Record<string, string>, body: VillageSync | string) =>
  call("/api/villages/sync", {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("Account", () => {
  it("merges each device's villages, newest change winning", async () => {
    const store = account(env, "#SYNC1");
    const t = Date.now();
    await store.sync({ villages: [village("#A", t, "old"), village("#B", t)], removed: {} });
    // RPC can't type the exports' open-ended fields, so name the answer's type.
    const merged = (await store.sync({
      villages: [village("#A", t + 5, "new"), village("#C", t + 2)],
      removed: { "#B": t + 3 },
    })) as VillageSync | null;
    expect(merged?.villages.map((v) => [v.id, v.label])).toEqual([
      ["#A", "new"],
      ["#C", "#C"],
    ]);
    expect(merged?.removed).toEqual({ "#B": t + 3 });
    expect(await store.villages()).toEqual(merged);
  });

  it("refuses more villages than an account syncs", async () => {
    const many = Array.from({ length: 26 }, (_, i) => village(`#V${i}`, 1));
    expect(await account(env, "#SYNC2").sync({ villages: many, removed: {} })).toBeNull();
  });
});

describe("village routes", () => {
  it("syncs the signed-in player's villages", async () => {
    const headers = await signedIn("#SYNC3");
    const res = await sync(headers, { villages: [village("#A", 1)], removed: {} });
    expect(res.status).toBe(200);
    const got = await call("/api/villages", { headers });
    expect(((await got.json()) as VillageSync).villages.map((v) => v.id)).toEqual(["#A"]);
    // Another player's villages are their own.
    const other = await call("/api/villages", { headers: await signedIn("#SYNC4") });
    expect(((await other.json()) as VillageSync).villages).toEqual([]);
  });

  it("needs a session, this site, and villages that parse", async () => {
    expect((await call("/api/villages")).status).toBe(401);
    expect((await sync({ Origin: ORIGIN }, { villages: [], removed: {} })).status).toBe(401);
    const headers = await signedIn("#SYNC5");
    expect(
      (await sync({ ...headers, Origin: "https://evil.test" }, { villages: [], removed: {} }))
        .status,
    ).toBe(403);
    expect((await sync(headers, "{")).status).toBe(400);
    expect((await sync(headers, JSON.stringify({ villages: [{ id: 1 }] }))).status).toBe(400);
  });
});
