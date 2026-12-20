import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const get = (path: string) => exports.default.fetch(`http://cocoon.test${path}`);

describe("API", () => {
  it("reports health", async () => {
    const res = await get("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("rejects invalid player tags before calling upstream", async () => {
    const res = await get("/api/players/NOT-A-TAG");
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "bad_request" });
  });

  it("says when no API token is configured", async () => {
    const res = await get(`/api/players/${encodeURIComponent("#2PP")}`);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "not_configured" });
  });

  it("rejects invalid clan tags and short clan searches", async () => {
    const bad = await get("/api/clans/NOT-A-TAG");
    expect(bad.status).toBe(400);
    const short = await get("/api/clans?name=ab");
    expect(short.status).toBe(400);
    expect(await short.json()).toMatchObject({ error: "bad_request" });
  });

  it("rejects invalid tags for wars, the league and raids", async () => {
    expect((await get("/api/clans/NOT-A-TAG/war")).status).toBe(400);
    expect((await get("/api/clans/NOT-A-TAG/warlog")).status).toBe(400);
    expect((await get("/api/clans/NOT-A-TAG/cwl")).status).toBe(400);
    expect((await get("/api/clans/NOT-A-TAG/raids")).status).toBe(400);
  });

  it("says clan lookups need an API token too", async () => {
    const res = await get(`/api/clans/${encodeURIComponent("#2PP")}`);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "not_configured" });
  });

  it("answers unknown API routes with JSON", async () => {
    const res = await get("/api/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: "not_found" });
  });
});
