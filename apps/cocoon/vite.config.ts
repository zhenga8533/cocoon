import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Files the service worker caches at install, beside what the build emits. */
const STATIC_FILES = ["/favicon.svg", "/egg.svg", "/manifest.webmanifest", "/game/icons.json"];

/** A file's contents; the icon list is missing from a build without the game's art. */
const read = (path: string) => {
  const url = new URL(path, import.meta.url);
  return existsSync(url) ? readFileSync(url, "utf8") : "";
};

/**
 * Emits /sw.js from src/sw/sw.js with the client build's scripts, styles and fonts to cache at
 * install, and a version that changes with them or the page itself, so a new deploy replaces the old cache.
 */
function serviceWorker(): Plugin {
  return {
    name: "cocoon-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      if (this.environment.name !== "client") return;
      const files = [
        ...Object.keys(bundle)
          .filter((file) => /\.(js|css|woff2|svg|png|webp)$/.test(file))
          .map((file) => `/${file}`),
        ...STATIC_FILES,
      ].sort();
      const template = readFileSync(new URL("src/sw/sw.js", import.meta.url), "utf8");
      const version = createHash("sha256")
        .update(`${template}\n${files.join("\n")}`)
        // These keep their names when their contents change.
        .update(["index.html", ...STATIC_FILES.map((file) => `public${file}`)].map(read).join("\n"))
        .digest("hex")
        .slice(0, 12);
      const source = template
        .replace("__VERSION__", version)
        .replace("__PRECACHE__", JSON.stringify(files));
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare(), serviceWorker()],
  build: {
    rolldownOptions: {
      treeshake: {
        // Core is pure functions behind one index. Knowing that, the build puts each module with
        // the pages that use it instead of everything in the first download.
        moduleSideEffects: [{ test: /packages\/core\/src\//, sideEffects: false }],
      },
    },
  },
});
