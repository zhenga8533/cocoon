/**
 * The first message of the game's own client protocol, used only to learn the current content
 * fingerprint: a client that says it has old content is turned away with a "content update"
 * message that carries the new `fingerprint.json`. Nothing else is sent; it never logs in.
 *
 * Messages are a 7-byte header (u16 type, u24 payload length, u16 message version, all big
 * endian) and a payload of big-endian ints and length-prefixed UTF-8 strings.
 */
import { inflateSync } from "node:zlib";

export const CLIENT_HELLO = 10100;
export const LOGIN_FAILED = 20103;
/** `LoginFailed` error code meaning "your content is out of date". */
export const CONTENT_UPDATE = 7;

const HEADER = 7;

/** An app version as the client sends it: `19.32.24` is major 19, minor 32, build 24. */
export interface AppVersion {
  major: number;
  minor: number;
  build: number;
}

export function parseAppVersion(version: string): AppVersion {
  const match = /^(\d+)\.(\d+)(?:\.(\d+))?$/.exec(version.trim());
  if (!match) throw new Error(`not an app version: ${version}`);
  return { major: Number(match[1]), minor: Number(match[2]), build: Number(match[3] ?? 0) };
}

function message(type: number, payload: Buffer): Buffer {
  const header = Buffer.alloc(HEADER);
  header.writeUInt16BE(type, 0);
  header.writeUIntBE(payload.length, 2, 3);
  return Buffer.concat([header, payload]);
}

function string(value: string): Buffer {
  const bytes = Buffer.from(value, "utf8");
  const length = Buffer.alloc(4);
  length.writeInt32BE(bytes.length);
  return Buffer.concat([length, bytes]);
}

function ints(...values: number[]): Buffer {
  const out = Buffer.alloc(values.length * 4);
  values.forEach((value, i) => {
    out.writeInt32BE(value, i * 4);
  });
  return out;
}

/** A `ClientHello` from an Android client of `version` holding the content `fingerprint`. */
export function clientHello(version: AppVersion, fingerprint: string, keyVersion: number): Buffer {
  const DEVICE_ANDROID = Number(process.env.PROBE_DEVICE ?? 2);
  const STORE_GOOGLE_PLAY = Number(process.env.PROBE_STORE ?? 2);
  const PROTOCOL = Number(process.env.PROBE_PROTOCOL ?? 2);
  return message(
    CLIENT_HELLO,
    Buffer.concat([
      ints(PROTOCOL, keyVersion, version.major, version.minor, version.build),
      string(fingerprint),
      ints(DEVICE_ANDROID, STORE_GOOGLE_PLAY),
    ]),
  );
}

/** The first whole message in `data`, or null while more bytes are needed. */
export function readMessage(data: Buffer): { type: number; payload: Buffer } | null {
  if (data.length < HEADER) return null;
  const length = data.readUIntBE(2, 3);
  if (data.length < HEADER + length) return null;
  return { type: data.readUInt16BE(0), payload: data.subarray(HEADER, HEADER + length) };
}

export interface ServerAnswer {
  type: number;
  /** `LoginFailed`'s error code. */
  errorCode?: number;
  /** The content fingerprint the server wants the client to have, when it says. */
  fingerprint?: string;
  /** The game version that content belongs to, when it says. */
  gameVersion?: string;
}

const SHA = /"sha"\s*:\s*"([0-9a-f]{40})"/;
const VERSION = /"version"\s*:\s*"([0-9.]+)"/;

/**
 * Reads the server's answer. The fingerprint JSON comes as a plain string in some versions and
 * zlib-compressed in others, so both are looked for rather than relying on field positions.
 */
export function readAnswer(type: number, payload: Buffer): ServerAnswer {
  const answer: ServerAnswer = { type };
  if (type !== LOGIN_FAILED) return answer;
  if (payload.length >= 4) answer.errorCode = payload.readInt32BE(0);
  for (const text of fingerprintTexts(payload)) {
    const sha = SHA.exec(text)?.[1];
    if (!sha) continue;
    answer.fingerprint = sha;
    const version = VERSION.exec(text)?.[1];
    if (version) answer.gameVersion = version;
    break;
  }
  return answer;
}

function* fingerprintTexts(payload: Buffer): Generator<string> {
  yield payload.toString("latin1");
  for (let at = 0; at + 2 <= payload.length; at++) {
    const cmf = payload[at] as number;
    const flg = payload[at + 1] as number;
    // A zlib header: deflate, and the two bytes a multiple of 31.
    if ((cmf & 0x0f) !== 8 || ((cmf << 8) | flg) % 31 !== 0) continue;
    try {
      yield inflateSync(payload.subarray(at), { finishFlush: 2 /* Z_SYNC_FLUSH */ }).toString(
        "utf8",
      );
    } catch {
      // Not compressed data after all.
    }
  }
}
