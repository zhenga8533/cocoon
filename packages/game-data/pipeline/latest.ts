/**
 * Finds the current game version's content fingerprint.
 *
 *   pnpm data:latest [--key-version <n>] [--verbose]
 *
 * Asks the App Store for the current app version, then says hello to the game server as that
 * version holding the bundle's content (see `handshake.ts`). If the content is out of date, the
 * server answers with the current fingerprint. Prints it, and in GitHub Actions also writes
 * `fingerprint`, `version` and `changed` (true or false) to the step's outputs.
 */
import { appendFile } from "node:fs/promises";
import { connect } from "node:net";
import { parseArgs } from "node:util";
import { z } from "zod";
import bundleJson from "../data/game-data.json" with { type: "json" };
import {
  type AppVersion,
  CONTENT_UPDATE,
  clientHello,
  LOGIN_FAILED,
  parseAppVersion,
  readAnswer,
  readMessage,
  type ServerAnswer,
} from "./handshake.ts";

const APP_STORE_ID = 529479190;
const GAME_HOST = "gamea.clashofclans.com";
const GAME_PORT = 9339;
/** The encryption key generation the client claims; the hello itself is never encrypted. */
const KEY_VERSION = 0;
const TIMEOUT_MS = 15_000;

const { values } = parseArgs({
  options: {
    "key-version": { type: "string" },
    "app-version": { type: "string" },
    host: { type: "string" },
    verbose: { type: "boolean", default: false },
  },
});

const AppStoreLookup = z.object({
  results: z.array(z.object({ version: z.string() })).min(1),
});

async function appVersion(): Promise<string> {
  const url = `https://itunes.apple.com/lookup?id=${APP_STORE_ID}&country=us`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GET ${url}: HTTP ${response.status}`);
  const lookup = AppStoreLookup.parse(await response.json());
  return lookup.results[0]?.version as string;
}

function hello(version: AppVersion, fingerprint: string, keyVersion: number) {
  return new Promise<ServerAnswer & { raw: Buffer }>((resolve, reject) => {
    const socket = connect({ host: values.host ?? GAME_HOST, port: GAME_PORT });
    let data = Buffer.alloc(0);
    const finish = (error?: Error) => {
      socket.destroy();
      if (error) return reject(error);
      const message = readMessage(data);
      if (!message) return reject(new Error(`no whole answer (${data.length} bytes)`));
      resolve({ ...readAnswer(message.type, message.payload), raw: message.payload });
    };
    socket.setTimeout(TIMEOUT_MS, () => finish(data.length ? undefined : new Error("timed out")));
    socket.on("connect", () => socket.write(clientHello(version, fingerprint, keyVersion)));
    socket.on("data", (chunk) => {
      data = Buffer.concat([data, chunk]);
      if (readMessage(data)) finish();
    });
    socket.on("end", () => finish());
    socket.on("error", (error) => finish(error));
  });
}

const current = process.env.PROBE_FP ?? bundleJson.fingerprint;
const appVersionText = values["app-version"] ?? (await appVersion());
const version = parseAppVersion(appVersionText);
const keyVersion = Number(values["key-version"] ?? KEY_VERSION);
console.log(`App version ${appVersionText}; bundle content ${current}`);

const answer = await hello(version, current, keyVersion);
if (values.verbose) {
  console.log(`Answer: message ${answer.type}, error code ${answer.errorCode ?? "-"}`);
  const fields: string[] = [];
  for (let at = 4; at + 4 <= answer.raw.length && fields.length < 8; ) {
    const length = answer.raw.readInt32BE(at);
    at += 4;
    if (length < 0) fields.push("null");
    else if (length > 4096 || at + length > answer.raw.length) break;
    else {
      fields.push(JSON.stringify(answer.raw.subarray(at, at + length).toString("utf8").slice(0, 120)));
      at += length;
    }
  }
  console.log(`  fields: ${fields.join(" | ")} (${answer.raw.length} bytes)`);
}

let latest: string;
if (answer.fingerprint) {
  latest = answer.fingerprint;
} else if (answer.type !== LOGIN_FAILED) {
  // The server went ahead with the login (and we hang up): this content is current.
  latest = current;
} else {
  const reason = answer.errorCode === CONTENT_UPDATE ? "sent no fingerprint" : "refused the hello";
  throw new Error(`The server ${reason} (error code ${answer.errorCode ?? "none"}).`);
}

const changed = latest !== current;
console.log(
  changed
    ? `New content: ${latest}${answer.gameVersion ? ` (game ${answer.gameVersion})` : ""}`
    : "Game data is up to date.",
);
if (process.env.GITHUB_OUTPUT) {
  await appendFile(
    process.env.GITHUB_OUTPUT,
    `fingerprint=${latest}\nversion=${answer.gameVersion ?? appVersionText}\nchanged=${changed}\n`,
  );
}
