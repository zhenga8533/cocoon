/**
 * Checks whether the game has new content since the data was taken.
 *
 *   pnpm data:check
 *
 * Reads `assets/fingerprint.json` out of the newest Android app package (only that file is
 * transferred) and compares its content version with the bundle's `gameVersion`. Prints the
 * result, and in GitHub Actions also writes `fingerprint`, `game-version`, `app-version` and
 * `outdated` (true or false) to the step's outputs. The **Update game data** workflow runs it
 * daily and updates the data when the game is newer.
 */
import { appendFile } from "node:fs/promises";
import bundleJson from "../data/game-data.json" with { type: "json" };
import { isNewer, latestRelease } from "./release.ts";

const bundle = bundleJson as { fingerprint: string; gameVersion?: string };
const latest = await latestRelease();
const outdated =
  latest.fingerprint !== bundle.fingerprint && isNewer(latest.gameVersion, bundle.gameVersion);

console.log(
  `Newest app${latest.appVersion ? ` ${latest.appVersion}` : ""}: content ${latest.gameVersion} (${latest.fingerprint})`,
);
console.log(`Game data: content ${bundle.gameVersion ?? "unknown"} (${bundle.fingerprint})`);
console.log(outdated ? "The game has new content since the data was taken." : "Up to date.");
if (process.env.GITHUB_OUTPUT) {
  await appendFile(
    process.env.GITHUB_OUTPUT,
    [
      `fingerprint=${latest.fingerprint}`,
      `game-version=${latest.gameVersion}`,
      `app-version=${latest.appVersion ?? ""}`,
      `outdated=${outdated}`,
      "",
    ].join("\n"),
  );
}
