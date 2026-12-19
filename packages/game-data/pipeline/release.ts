import { inflateRawSync } from "node:zlib";
import { z } from "zod";

/**
 * The newest Android build of the game, from APKPure. The package holds
 * `assets/fingerprint.json`, which names the content (fingerprint) that build ships with.
 */
export const APK_URL = "https://d.apkpure.net/b/APK/com.supercell.clashofclans?version=latest";

/** Reads bytes `start` to `end` (inclusive) of a file. */
export type ReadRange = (start: number, end: number) => Promise<Uint8Array>;

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
/** End-of-central-directory record: 22 bytes plus a comment of up to 65535. */
const EOCD_MAX = 22 + 0xffff;

/**
 * Reads one file out of a zip archive (an APK is one) through range reads, so only the
 * directory and that file are transferred, not the whole archive.
 */
export async function readZipEntry(
  read: ReadRange,
  size: number,
  name: string,
): Promise<Uint8Array> {
  const tail = view(await read(Math.max(0, size - EOCD_MAX), size - 1));
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip archive (no end-of-central-directory record)");
  const dirSize = tail.getUint32(eocd + 12, true);
  const dirOffset = tail.getUint32(eocd + 16, true);
  if (dirOffset === 0xffffffff || dirSize === 0xffffffff) {
    throw new Error("zip64 archives are not supported");
  }

  const dirBytes = await read(dirOffset, dirOffset + dirSize - 1);
  const dir = view(dirBytes);
  const decoder = new TextDecoder();
  for (let p = 0; p + 46 <= dir.byteLength; ) {
    if (dir.getUint32(p, true) !== CENTRAL) throw new Error("corrupt zip central directory");
    const method = dir.getUint16(p + 10, true);
    const packed = dir.getUint32(p + 20, true);
    const length = dir.getUint32(p + 24, true);
    const nameLength = dir.getUint16(p + 28, true);
    const extraLength = dir.getUint16(p + 30, true);
    const commentLength = dir.getUint16(p + 32, true);
    const offset = dir.getUint32(p + 42, true);
    const entry = decoder.decode(dirBytes.subarray(p + 46, p + 46 + nameLength));
    p += 46 + nameLength + extraLength + commentLength;
    if (entry !== name) continue;

    const local = view(await read(offset, offset + 29));
    if (local.getUint32(0, true) !== LOCAL) throw new Error(`corrupt zip entry ${name}`);
    const start = offset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
    const data = packed === 0 ? new Uint8Array() : await read(start, start + packed - 1);
    let bytes: Uint8Array;
    if (method === 0) bytes = data;
    else if (method === 8) bytes = new Uint8Array(inflateRawSync(data));
    else throw new Error(`zip compression method ${method} is not supported`);
    if (bytes.byteLength !== length) throw new Error(`${name}: expected ${length} bytes`);
    return bytes;
  }
  throw new Error(`${name} is not in the archive`);
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

const Fingerprint = z.looseObject({
  sha: z.string().regex(/^[0-9a-f]{40}$/),
  version: z.string().regex(/^\d+(\.\d+)*$/),
});

/** The content an app package ships with, from its `assets/fingerprint.json`. */
export function shippedContent(json: unknown): { fingerprint: string; gameVersion: string } {
  const { sha, version } = Fingerprint.parse(json);
  return { fingerprint: sha, gameVersion: version };
}

/** The app version in a download's file name, e.g. `Clash+of+Clans_19.32.21_APKPure.apk`. */
export function appVersionFromFilename(contentDisposition: string | null): string | undefined {
  return contentDisposition?.match(/_(\d+(?:\.\d+)+)_[^_]*\.apk/i)?.[1];
}

/** Whether `candidate` is a later version than `current`, compared part by part. */
export function isNewer(candidate: string, current: string | undefined): boolean {
  if (!current) return true;
  const parts = (version: string) => version.split(".").map(Number);
  const [a, b] = [parts(current), parts(candidate)];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (b[i] ?? 0) - (a[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

export interface Release {
  fingerprint: string;
  gameVersion: string;
  appVersion?: string;
}

/** The content the newest app package ships with. Transfers a few megabytes of it, not all. */
export async function latestRelease(url = APK_URL): Promise<Release> {
  // The first request follows the redirect to the package itself, and tells its size and name.
  const probe = await fetch(url, { headers: { range: "bytes=0-0" } });
  await probe.body?.cancel();
  if (probe.status !== 206) throw new Error(`GET ${url}: HTTP ${probe.status}, not a range`);
  const size = Number(probe.headers.get("content-range")?.match(/\/(\d+)$/)?.[1]);
  if (!Number.isSafeInteger(size) || size <= 0) throw new Error(`GET ${url}: no file size`);

  const read: ReadRange = async (start, end) => {
    const response = await fetch(probe.url, { headers: { range: `bytes=${start}-${end}` } });
    if (response.status !== 206) throw new Error(`GET ${probe.url}: HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength !== end - start + 1) throw new Error("short range read");
    return bytes;
  };
  const json = await readZipEntry(read, size, "assets/fingerprint.json");
  const appVersion = appVersionFromFilename(probe.headers.get("content-disposition"));
  return {
    ...shippedContent(JSON.parse(new TextDecoder().decode(json))),
    ...(appVersion ? { appVersion } : {}),
  };
}
