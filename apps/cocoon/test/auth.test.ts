import { env, exports } from "cloudflare:workers";
import type { CocClient } from "@cocoon/coc-api";
import { describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE, signIn } from "../src/worker/auth";
import { directory, SESSION_SECONDS } from "../src/worker/directory";

const ORIGIN = "http://cocoon.test";
const call = (path: string, init: RequestInit = {}) =>
  exports.default.fetch(new Request(`${ORIGIN}${path}`, init));

/** A client whose token check and player lookup answer as given. */
const fakeClient = (valid: boolean) =>
  ({
    verifyToken: vi.fn(async () => valid),
    getPlayer: vi.fn(async (tag: string) => ({ tag, name: "Chief" })),
  }) as unknown as CocClient;

describe("Directory", () => {
  it("finds a session by its token, and forgets it once ended", async () => {
    const dir = directory(env);
    const { token } = await dir.createSession("#2PP", "Chief");
    expect(await dir.session(token)).toMatchObject({ tag: "#2PP", name: "Chief" });
    expect(await dir.session(`${token}x`)).toBeNull();
    await dir.endSession(token);
    expect(await dir.session(token)).toBeNull();
  });

  it("ends sessions that run out, and renews those past half their life", async () => {
    const dir = directory(env);
    const life = SESSION_SECONDS * 1000;
    const start = Date.UTC(2026, 0, 1);
    const old = await dir.createSession("#2PP", "Chief", start);
    expect(await dir.session(old.token, start + life + 1)).toBeNull();

    // Ones left to run out are cleared at the next sign-in, even asked for at an earlier time.
    const forgotten = await dir.createSession("#2PP", "Chief", start);
    await dir.createSession("#2PP", "Chief", start + life + 1);
    expect(await dir.session(forgotten.token, start)).toBeNull();

    const fresh = await dir.createSession("#2PP", "Chief", start);
    const later = start + life * 0.75;
    expect((await dir.session(fresh.token, later))?.expiresAt).toBe(later + life);
  });

  it("allows a few attempts per window", async () => {
    const dir = directory(env);
    const now = Date.UTC(2026, 0, 1);
    const tries = [];
    for (let i = 0; i < 4; i++) tries.push(await dir.allowAttempt("k", 3, 60_000, now + i));
    expect(tries).toEqual([true, true, true, false]);
    expect(await dir.allowAttempt("k", 3, 60_000, now + 60_010)).toBe(true);
  });
});

describe("signIn", () => {
  const deps = (valid: boolean) => ({
    client: fakeClient(valid),
    directory: directory(env),
    address: `test-${Math.random()}`,
  });

  it("starts a session when the token is the player's", async () => {
    const result = await signIn({ tag: "2pp", token: "abc" }, deps(true));
    expect(result).toMatchObject({ ok: true, account: { tag: "#2PP", name: "Chief" } });
    if (result.ok)
      expect(await directory(env).session(result.token)).toMatchObject({ tag: "#2PP" });
  });

  it("refuses a token that isn't theirs", async () => {
    const result = await signIn({ tag: "#9YY", token: "nope" }, deps(false));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(401);
      expect(await result.response.json()).toMatchObject({ error: "invalid_token" });
    }
  });

  it("checks the request before asking Supercell", async () => {
    const d = deps(true);
    const result = await signIn({ tag: "not a tag", token: "abc" }, d);
    expect(result.ok || result.response.status).toBe(400);
    expect(d.client.verifyToken).not.toHaveBeenCalled();
  });

  it("stops after a few tries for one player", async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      const result = await signIn({ tag: "#8QQ", token: "nope" }, deps(false));
      statuses.push(result.ok ? 200 : result.response.status);
    }
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  });
});

describe("auth routes", () => {
  it("answers no account without a session", async () => {
    const res = await call("/api/auth/me");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ account: null });
  });

  it("knows the player from the session cookie, and signs out", async () => {
    const { token } = await directory(env).createSession("#2PP", "Chief");
    const cookie = `${SESSION_COOKIE}=${token}`;
    const me = await call("/api/auth/me", { headers: { Cookie: cookie } });
    expect(await me.json()).toEqual({ account: { tag: "#2PP", name: "Chief" } });

    const out = await call("/api/auth/sign-out", {
      method: "POST",
      headers: { Cookie: cookie, Origin: ORIGIN },
    });
    expect(out.headers.get("Set-Cookie")).toContain(`${SESSION_COOKIE}=;`);
    expect(await directory(env).session(token)).toBeNull();
  });

  it("refuses sign-in and sign-out from another site", async () => {
    for (const path of ["/api/auth/sign-in", "/api/auth/sign-out"]) {
      const res = await call(path, { method: "POST", headers: { Origin: "https://evil.test" } });
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ error: "forbidden" });
    }
  });

  it("says sign-in needs an API token on the server", async () => {
    const res = await call("/api/auth/sign-in", {
      method: "POST",
      headers: { Origin: ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ tag: "#2PP", token: "abc" }),
    });
    expect(res.status).toBe(503);
  });
});
