import { randomBytes } from "node:crypto";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  appVersionFromFilename,
  isNewer,
  type ReadRange,
  readZipEntry,
  shippedContent,
} from "../pipeline/release.ts";

/** A zip archive of the given files: deflated when `deflate`, else stored. */
function zip(files: Record<string, string>, deflate = true, comment = ""): Uint8Array {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = encoder.encode(name);
    const raw = encoder.encode(text);
    const data = deflate ? new Uint8Array(deflateRawSync(raw)) : raw;
    const local = new Uint8Array(30 + nameBytes.length + 3 + data.length);
    const l = new DataView(local.buffer);
    l.setUint32(0, 0x04034b50, true);
    l.setUint16(8, deflate ? 8 : 0, true);
    l.setUint32(18, data.length, true);
    l.setUint32(22, raw.length, true);
    l.setUint16(26, nameBytes.length, true);
    l.setUint16(28, 3, true); // an extra field the reader must skip
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length + 3);
    const central = new Uint8Array(46 + nameBytes.length);
    const c = new DataView(central.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(10, deflate ? 8 : 0, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, raw.length, true);
    c.setUint16(28, nameBytes.length, true);
    c.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const commentBytes = encoder.encode(comment);
  const dirSize = centrals.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22 + commentBytes.length);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, centrals.length, true);
  e.setUint16(10, centrals.length, true);
  e.setUint32(12, dirSize, true);
  e.setUint32(16, offset, true);
  e.setUint16(20, commentBytes.length, true);
  end.set(commentBytes, 22);
  const out = new Uint8Array(offset + dirSize + end.length);
  let p = 0;
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}

/** Range reads over `bytes`, recording how many bytes were transferred. */
function reader(bytes: Uint8Array) {
  const state = { transferred: 0 };
  const read: ReadRange = async (start, end) => {
    state.transferred += end - start + 1;
    return bytes.slice(start, end + 1);
  };
  return { read, state };
}

const FINGERPRINT = JSON.stringify({
  files: [{ file: "logic/buildings.csv", sha: "1".repeat(40) }],
  sha: "475cb6a2d13043762034ddd6a198bad23e0782eb",
  version: "18.0.2",
});

describe("readZipEntry", () => {
  // Random, so it doesn't compress away: the archive is far bigger than what is read.
  const big = randomBytes(150_000).toString("base64");
  const archive = zip({ "lib/huge.so": big, "assets/fingerprint.json": FINGERPRINT }, true, "hi");

  it("reads one deflated file, transferring little of the archive", async () => {
    const { read, state } = reader(archive);
    const bytes = await readZipEntry(read, archive.length, "assets/fingerprint.json");
    expect(new TextDecoder().decode(bytes)).toBe(FINGERPRINT);
    expect(state.transferred).toBeLessThan(archive.length / 2);
  });

  it("reads stored files", async () => {
    const stored = zip({ "a.txt": "hello" }, false);
    const bytes = await readZipEntry(reader(stored).read, stored.length, "a.txt");
    expect(new TextDecoder().decode(bytes)).toBe("hello");
  });

  it("says when the file or the archive is missing", async () => {
    await expect(readZipEntry(reader(archive).read, archive.length, "nope")).rejects.toThrow(
      "not in the archive",
    );
    const junk = new Uint8Array(100);
    await expect(readZipEntry(reader(junk).read, junk.length, "a")).rejects.toThrow(
      "not a zip archive",
    );
  });
});

describe("shippedContent", () => {
  it("reads the fingerprint and content version", () => {
    expect(shippedContent(JSON.parse(FINGERPRINT))).toEqual({
      fingerprint: "475cb6a2d13043762034ddd6a198bad23e0782eb",
      gameVersion: "18.0.2",
    });
  });

  it("refuses anything else", () => {
    expect(() => shippedContent({ sha: "../x", version: "1" })).toThrow();
    expect(() => shippedContent({ sha: "a".repeat(40) })).toThrow();
  });
});

describe("appVersionFromFilename", () => {
  it("reads the version from the download's name", () => {
    expect(
      appVersionFromFilename('attachment; filename="Clash+of+Clans_19.32.21_APKPure.apk"'),
    ).toBe("19.32.21");
    expect(appVersionFromFilename("attachment")).toBeUndefined();
    expect(appVersionFromFilename(null)).toBeUndefined();
  });
});

describe("isNewer", () => {
  it("compares versions part by part", () => {
    expect(isNewer("18.0.2", "18.0.2")).toBe(false);
    expect(isNewer("18.0.10", "18.0.2")).toBe(true);
    expect(isNewer("19.0", "18.5.1")).toBe(true);
    expect(isNewer("18.0.1", "18.0.2")).toBe(false);
  });

  it("treats data without a recorded version as old", () => {
    expect(isNewer("18.0.2", undefined)).toBe(true);
  });
});
