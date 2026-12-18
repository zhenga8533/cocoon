import { cloudflareTest } from "@cloudflare/vitest-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        // The Worker API, in the Workers runtime.
        // The art bucket isn't in wrangler.jsonc until it exists; tests get a local one.
        plugins: [
          cloudflareTest({
            wrangler: { configPath: "./wrangler.jsonc" },
            miniflare: { r2Buckets: ["ART"] },
          }),
        ],
        test: { name: "worker", include: ["test/**/*.test.ts"] },
      },
      {
        // The React app, in a real browser.
        plugins: [react(), tailwindcss()],
        // Pre-bundle every client dependency up front. A dependency Vite finds mid-run makes it
        // reload the page, which loads React twice and fails whichever test is running (seen on a
        // cold cache, as in CI). Add new client packages here.
        optimizeDeps: {
          include: [
            "@base-ui/react/alert-dialog",
            "@base-ui/react/collapsible",
            "@base-ui/react/csp-provider",
            "@base-ui/react/field",
            "@base-ui/react/input",
            "@base-ui/react/meter",
            "@base-ui/react/number-field",
            "@base-ui/react/radio",
            "@base-ui/react/radio-group",
            "@base-ui/react/select",
            "@base-ui/react/switch",
            "@base-ui/react/tabs",
            "@tanstack/react-query",
            "@tanstack/react-router",
            "class-variance-authority",
            "clsx",
            "lucide-react",
            "react",
            "react/jsx-dev-runtime",
            "react-dom",
            "react-dom/client",
            "tailwind-merge",
            "vitest-browser-react",
            "zod",
            "zustand",
            "zustand/middleware",
          ],
        },
        test: {
          name: "client",
          include: ["src/client/**/*.test.tsx"],
          setupFiles: ["src/client/test-setup.ts"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium" }],
            screenshotFailures: false,
          },
        },
      },
    ],
  },
});
