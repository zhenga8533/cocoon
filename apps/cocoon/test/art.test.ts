import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const bucket = (env as unknown as { ART: R2Bucket }).ART;
const get = (path: string, init?: RequestInit) =>
  exports.default.fetch(`http://cocoon.test${path}`, init);

describe("art", () => {
  it("has an empty manifest before any art is uploaded", async () => {
    const res = await get("/art/manifest.json");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ version: 1, icons: {} });
  });

  it("serves a hashed icon, cached for good", async () => {
    await bucket.put("cannon-1.0123456789ab.webp", new Uint8Array([1, 2, 3]));
    const res = await get("/art/cannon-1.0123456789ab.webp");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/webp");
    expect(res.headers.get("Cache-Control")).toContain("immutable");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("serves the manifest with a short cache", async () => {
    await bucket.put("manifest.json", JSON.stringify({ version: 1, icons: {} }));
    const res = await get("/art/manifest.json");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=300");
    expect(await res.json()).toEqual({ version: 1, icons: {} });
  });

  it("only serves names the pipeline makes", async () => {
    await bucket.put("notes.txt", "secret");
    expect((await get("/art/notes.txt")).status).toBe(404);
    expect((await get("/art/cannon-1.ffffffffffff.webp")).status).toBe(404);
  });

  it("is read-only", async () => {
    const res = await get("/art/manifest.json", { method: "PUT", body: "{}" });
    expect(res.status).toBe(405);
  });
});
