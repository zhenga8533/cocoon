/**
 * Checks whether the game has been updated since the data was taken.
 *
 *   pnpm data:check
 *
 * Compares the app version on the App Store with the bundle's `appVersion`. Prints the result,
 * and in GitHub Actions also writes `store`, `data` and `outdated` (true or false) to the step's
 * outputs. The **Check for game updates** workflow runs it daily and opens an issue when the
 * game is newer.
 */
import { appendFile } from "node:fs/promises";
import bundleJson from "../data/game-data.json" with { type: "json" };
import { APP_STORE_LOOKUP, isOutdated, storeVersion } from "./appVersion.ts";

const response = await fetch(APP_STORE_LOOKUP);
if (!response.ok) throw new Error(`GET ${APP_STORE_LOOKUP}: HTTP ${response.status}`);
const store = storeVersion(await response.json());
const data: string | undefined = (bundleJson as { appVersion?: string }).appVersion;
const outdated = isOutdated(data, store);

console.log(`App Store: ${store}; game data: ${data ?? "unknown app version"}`);
console.log(outdated ? "The game has been updated since the data was taken." : "Up to date.");
if (process.env.GITHUB_OUTPUT) {
  await appendFile(
    process.env.GITHUB_OUTPUT,
    `store=${store}\ndata=${data ?? ""}\noutdated=${outdated}\n`,
  );
}
