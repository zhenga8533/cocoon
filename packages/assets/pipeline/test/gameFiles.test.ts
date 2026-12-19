import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GameFileError, GameFiles, parseAttachmentHeader } from "../gameFiles.ts";

/** An attachment holding `contents` for game path `path`, laid out as the game does. */
function attachment(path: string, contents: string): Uint8Array {
  const source = new TextEncoder().encode(`source_assets:/${path}`);
  const headerSize = Math.ceil((12 + source.length) / 8) * 8;
  const body = new TextEncoder().encode(contents);
  const bytes = new Uint8Array(headerSize + body.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 1, true);
  view.setUint32(4, headerSize, true);
  view.setUint32(8, source.length, true);
  bytes.set(source, 12);
  bytes.set(body, headerSize);
  return bytes;
}

describe("parseAttachmentHeader", () => {
  it("reads the game path and where the contents start", () => {
    expect(parseAttachmentHeader(attachment("sc/ui.sc", "SC"))).toEqual({
      path: "sc/ui.sc",
      dataOffset: 40,
    });
  });

  it("refuses anything else", () => {
    expect(() => parseAttachmentHeader(new Uint8Array(8))).toThrow(GameFileError);
    const cut = attachment("sc/ui.sc", "").slice(0, 20);
    expect(() => parseAttachmentHeader(cut)).toThrow("cut short");
  });
});

describe("GameFiles", () => {
  const dirs: string[] = [];
  afterEach(async () => {
    await Promise.all(dirs.map((dir) => rm(dir, { recursive: true })));
    dirs.length = 0;
  });

  /** Game files served from `served`, by path under the version, counting requests. */
  async function files(served: Record<string, Uint8Array | string>) {
    const dir = await mkdtemp(join(tmpdir(), "game-files-"));
    dirs.push(dir);
    const requests: string[] = [];
    const fetchImpl = async (url: string, init?: { headers?: Record<string, string> }) => {
      const path = url.replace(/^https:\/\/[^/]+\/abc\//, "");
      requests.push(path);
      const body = served[path];
      if (body === undefined) return new Response(null, { status: 403 });
      const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
      const range = init?.headers?.range?.match(/^bytes=(\d+)-(\d+)$/);
      return range
        ? new Response(bytes.slice(Number(range[1]), Number(range[2]) + 1), { status: 206 })
        : new Response(bytes);
    };
    return { game: new GameFiles("abc", dir, fetchImpl, () => {}), requests, dir };
  }

  const manifest = (...paths: string[]) =>
    JSON.stringify({ files: paths.map((file) => ({ file })) });
  const text = async (bytes: Promise<Uint8Array>) => new TextDecoder().decode(await bytes);

  it("downloads listed files as they are", async () => {
    const { game, requests } = await files({
      "fingerprint.json": manifest("sc/ui.sc"),
      "sc/ui.sc": "old layout",
    });
    expect(await text(game.get("sc/ui.sc"))).toBe("old layout");
    expect(requests).toEqual(["fingerprint.json", "sc/ui.sc"]);
  });

  it("finds other files among the attachments, and caches them", async () => {
    const { game, requests, dir } = await files({
      "fingerprint.json": manifest(
        "base-attachments/1.scattachment",
        "base-attachments/2.scattachment",
      ),
      "base-attachments/1.scattachment": attachment("sfx/boom.ogg", "boom"),
      "base-attachments/2.scattachment": attachment("sc/ui.sc", "new layout"),
    });
    expect(await text(game.get("sc/ui.sc"))).toBe("new layout");
    expect(requests.filter((r) => r === "base-attachments/2.scattachment")).toHaveLength(2);

    // A second run reads the index and the file from the cache.
    const again = new GameFiles(
      "abc",
      dir,
      () => Promise.reject(new Error("offline")),
      () => {},
    );
    expect(await text(again.get("sc/ui.sc"))).toBe("new layout");
  });

  it("says when a file is in neither place", async () => {
    const { game } = await files({ "fingerprint.json": manifest() });
    await expect(game.get("sc/missing.sc")).rejects.toThrow("is not in game version abc");
  });
});
