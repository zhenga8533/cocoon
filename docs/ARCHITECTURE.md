# Architecture

## Principles

- **Local-first.** A player's village lives in their browser. No account is needed to plan;
  optional sync comes later.
- **Pure core.** Game logic (`@cocoon/core`) is deterministic TypeScript with no I/O, so it is easy
  to test and runs anywhere: the browser, the Worker, a Web Worker, a future Discord bot.
- **Data is a build artifact.** Static game data is extracted and validated by a pipeline, never
  typed in by hand. A game update is a pull request with a reviewable JSON diff.
- **One deployable.** A single Cloudflare Worker serves the SPA and the `/api/*` routes, so
  there is one thing to deploy and one origin (no CORS).

## Request flow

```
Browser (React SPA)
  ├─ static assets ──────────────► Worker static assets (SPA fallback)
  └─ /api/players/:tag ──────────► Worker (Hono)
                                     ├─ Cache API hit → response
                                     └─ miss → RoyaleAPI proxy (fixed IP) → api.clashofclans.com
```

The official API locks keys to whitelisted IP addresses and doesn't allow browser (CORS) calls, so
the Worker holds the token and calls through a proxy with a fixed IP. Responses are cached at the
edge by normalised tag to stay well inside the API's rate limits.

## Packages

| Package             | Depends on       | Notes                                                     |
| ------------------- | ---------------- | --------------------------------------------------------- |
| `@cocoon/core`      | zod              | Tags, durations, builder scheduler, village export parser |
| `@cocoon/coc-api`   | core, zod        | Typed official-API client; validates responses            |
| `@cocoon/game-data` | zod              | Static data schemas; generated bundles later              |
| `@cocoon/assets`    | none             | Icon manifest lookup; art pipeline later                  |
| `cocoon` (app)      | all of the above | Worker + SPA                                              |

Packages export TypeScript source directly (`"exports": "./src/index.ts"`); Vite and Wrangler
bundle them, so there is no per-package build step.

## Planned additions

- **Persistence:** villages are in localStorage today (Zustand `persist`, validated on load);
  move to IndexedDB if saved data outgrows it, and D1 for optional sync.
- **Routing:** TanStack Router once there is more than one page.
- **Clan tools:** Cron Triggers polling wars and raids into D1.
- **Layout engine:** a separate package run in a Web Worker; Rust → WASM if it needs the speed.
