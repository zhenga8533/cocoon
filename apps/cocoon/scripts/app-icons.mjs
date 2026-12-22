// Draws the app's install icons from public/favicon.svg with Chromium: run with
// `node scripts/app-icons.mjs` after changing the logo, and commit the PNGs it writes.
// CHROMIUM_PATH picks a Chromium other than the one Playwright installed.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const publicDir = fileURLToPath(new URL("../public/", import.meta.url));
const svg = await readFile(`${publicDir}favicon.svg`, "utf8");
// Reads well on light and dark home screens alike, as phones can't switch a web app's icon.
const BACKGROUND = "radial-gradient(circle at 50% 42%, #a9d452 0%, #5b8f1c 48%, #27470c 100%)";

// name, size, share of the size the logo takes, and whether it sits on the background
const ICONS = [
  ["icon-192.png", 192, 1, false],
  ["icon-512.png", 512, 1, false],
  // Maskable icons get cropped to a circle or squircle: keep the logo in the middle 80%.
  ["icon-maskable-512.png", 512, 0.75, true],
  // iOS fills transparency with black, so its icon has the background.
  ["apple-touch-icon.png", 180, 0.86, true],
];

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
const page = await browser.newPage();
for (const [name, size, share, filled] of ICONS) {
  await page.setViewportSize({ width: size, height: size });
  const logo = Math.round(size * share);
  await page.setContent(
    `<html><body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:${filled ? BACKGROUND : "transparent"}">
      <div style="width:${logo}px;height:${logo}px${filled ? `;filter:drop-shadow(0 ${size * 0.02}px ${size * 0.03}px #0007)` : ""}">${svg.replace("<svg ", '<svg width="100%" height="100%" ')}</div>
    </body></html>`,
  );
  await page.screenshot({ path: `${publicDir}${name}`, omitBackground: !filled });
  console.log(`wrote public/${name}`);
}
await browser.close();
