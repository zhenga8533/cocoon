// Draws the app's icons from the egg in public/egg.svg: the logo (public/favicon.svg), which is the
// egg on a green tile, and the install icons, with Chromium. Run with `node scripts/app-icons.mjs`
// after changing the egg, and commit the files it writes.
// CHROMIUM_PATH picks a Chromium other than the one Playwright installed.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const publicDir = fileURLToPath(new URL("../public/", import.meta.url));
const egg = await readFile(`${publicDir}egg.svg`, "utf8");
const drawing = egg.slice(egg.indexOf("</title>") + "</title>".length, egg.lastIndexOf("</svg>"));

/**
 * The egg on the tile, which reads well on light and dark alike, as phones can't switch a web
 * app's icon. `share` is how much of the size the egg takes; `radius` rounds the corners, of 64.
 */
function tile(share, radius) {
  const offset = +(32 - 32 * share).toFixed(2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><title>Cocoon</title>
<defs><radialGradient id="tile" cx="0.5" cy="0.42" r="0.77"><stop offset="0" stop-color="#a9d452"/><stop offset="0.48" stop-color="#5b8f1c"/><stop offset="1" stop-color="#27470c"/></radialGradient></defs>
<rect width="64" height="64" rx="${radius}" fill="url(#tile)"/>
<g transform="translate(${offset} ${offset}) scale(${share})">${drawing}</g>
</svg>
`;
}

const logo = tile(0.88, 14);
await writeFile(`${publicDir}favicon.svg`, logo);
console.log("wrote public/favicon.svg");

// name, size, drawing
const ICONS = [
  ["icon-192.png", 192, logo],
  ["icon-512.png", 512, logo],
  // Maskable icons get cropped to a circle or squircle: keep the egg in the middle 80%.
  ["icon-maskable-512.png", 512, tile(0.75, 0)],
  // iOS rounds the corners itself, and fills transparency with black.
  ["apple-touch-icon.png", 180, tile(0.86, 0)],
];

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
const page = await browser.newPage();
for (const [name, size, svg] of ICONS) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0">${svg.replace("<svg ", `<svg style="display:block" width="${size}" height="${size}" `)}</body></html>`,
  );
  await page.screenshot({ path: `${publicDir}${name}`, omitBackground: true });
  console.log(`wrote public/${name}`);
}
await browser.close();
