# Cocoon

Unofficial Clash of Clans companion. pnpm monorepo; see README.md and docs/ARCHITECTURE.md.

## Commands

- `pnpm dev`: run the app (Vite + Worker) at http://localhost:5173
- `pnpm lint` / `pnpm format`: Biome
- `pnpm typecheck`, `pnpm test`, `pnpm build`: all must pass before committing (CI runs them)
- After changing `apps/cocoon/wrangler.jsonc`, run `pnpm --filter cocoon cf-typegen`

## Conventions

- Game logic goes in `packages/core` as pure functions with tests; no I/O, no React.
- UI: build pages from `apps/cocoon/src/client/ui` components, imported from their own files (no
  barrel). Colours only through theme tokens; big text through `text-game`; animations behind
  `motion-safe:`. Client tests run in Chromium (`*.test.tsx`); a new client package goes in
  `optimizeDeps.include` in `apps/cocoon/vitest.config.ts`.
- Game art is never committed: icons are drawn from the game files at build time
  (`pnpm icons:extract`) or linked from Supercell's Fan Kit CDN (see `packages/assets/README.md`).
  Show it through `GameIcon`, always with a fallback.
- Validate every external input (API responses, village exports, game data) with Zod.
- `/api/*` errors use the `ApiError` shape in `apps/cocoon/src/shared/api.ts`.
- Pin exact dependency versions.
- Never commit Supercell raw files (`raw/` folders are gitignored) or secrets (`.dev.vars`).
- Keep the Fan Content Policy disclaimer in the app footer and README.
