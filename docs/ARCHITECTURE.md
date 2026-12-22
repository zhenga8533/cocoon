# Architecture

## Principles

- **Local-first.** A player's village lives in their browser. No account is needed to plan;
  optional sync comes later.
- **Pure core.** Game logic (`@cocoon/core`) is deterministic TypeScript with no I/O, so it is easy
  to test and runs anywhere: the browser, the Worker, a Web Worker, a future Discord bot.
- **Data is a build artifact.** Static game data is extracted and validated by a pipeline, never
  typed in by hand. A game update is a pull request with a reviewable JSON diff, opened and merged by a
  daily workflow once CI passes.
- **One deployable.** A single Cloudflare Worker serves the SPA and the `/api/*` routes, so
  there is one thing to deploy and one origin (no CORS).

## Request flow

```
Browser (React SPA)
  ├─ static assets ──────────────► Worker static assets (SPA fallback)
  └─ /api/players/:tag ──────────► Worker (Hono)
     /api/clans/:tag, ?name=           │
     /api/clans/:tag/war, /warlog      │
     /api/clans/:tag/cwl, /raids       │
                                     ├─ Cache API hit → response
                                     └─ miss → RoyaleAPI proxy (fixed IP) → api.clashofclans.com
```

The official API locks keys to whitelisted IP addresses and doesn't allow browser (CORS) calls, so
the Worker holds the token and calls through a proxy with a fixed IP. Responses are cached at the
edge by normalised tag (or lowercased search name) to stay well inside the API's rate limits: two
minutes for players and clans, one for a current war, ten for war logs and searches, five for raid
weekends. A clan with a private war log answers its war routes with a `private` error, and the page
doesn't ask for them. `/cwl` is the one composed answer: the league group plus every drawn war in
it (up to 28 upstream calls, cached together for two minutes), cut down to each war's score and the
clan's own wars in full, so the page can rank the group itself.

### Sign-in

`POST /api/auth/sign-in` takes a player tag and the API token the game shows in its settings, and
asks the official API's `verifytoken` whether the token is that player's. The token is passed on,
never stored. On success the Worker starts a session in the `Directory` Durable Object (SQLite
storage, deployed with the Worker, so there is no database to create) and sets an HTTP-only
`__Host-session` cookie. The Directory keeps only a SHA-256 hash of the session token, the tag
and the name. Sessions last 90 days and renew when used in the second half. Sign-in is limited to
10 attempts per address and 5 per player every 15 minutes, and changing requests must come from
the site's own origin. `GET /api/auth/me` answers the account or `null`; `POST
/api/auth/sign-out` ends the session.

### Installing and offline

The app installs to a phone's home screen or as a desktop app (`public/manifest.webmanifest`,
with the logo and icons drawn from `public/egg.svg` by `apps/cocoon/scripts/app-icons.mjs`). A service worker,
`src/sw/sw.js`, is emitted as `/sw.js` by a small Vite plugin in `vite.config.ts` that fills in
the build's scripts, styles and fonts and a version hashed from them. It caches those at install,
so the planner and tools work offline: pages are fetched fresh and fall back to the cached app
shell, game icons are cached as they're shown, and `/api/*` is never cached. It's only registered
in production builds.

A new deploy's worker takes over at once, keeping the last version's files for pages still open on
it. Such a page shows a notice offering a refresh (`src/client/appUpdate.ts`); it never reloads by
itself, as it may hold unsaved input. The app looks for a new version when it's opened, and when
it comes back into view after half an hour or more.

### Village sync

Signed in, the browser keeps its saved villages in step with the player's `Account` Durable
Object (SQLite, keyed by tag). Every village carries the time it last changed, and a removal is
kept as a tombstone with its time. `POST /api/villages/sync` takes the device's villages and
removals, merges them with the account's (`mergeSynced` in core: per village, the newest change
wins, an edit or a removal) and answers the merge, which the browser merges back in with the same
function. The client syncs on sign-in, 1.5 s after a change and when the page comes back into
view. A change is always dated after the last one
known, so a device whose clock runs fast can't undo it, and removals are only sent to the account they
were made under. An account syncs up to 25 villages; tombstones are dropped after 180 days. The current
village and undo steps stay per device.

### Clan history

The official API keeps only a clan's current war and the scores of past ones, so a Cron Trigger
(every 10 minutes) records them. The `Directory` lists the tracked clans: signing in adds the
player's clan, and a signed-in member can add it from the History tab (`POST
/api/clans/:tag/track`, checked against the player's current clan). Each run visits the six clans
waiting longest that weren't visited in the last 25 minutes: it saves the current war while it is
being fought or just over, and once a day the last three raid weekends. Each clan's wars and
weekends live in its own `ClanHistory` Durable Object (SQLite, keyed by tag), stored as the API
answered them; a war saved as over is never replaced by an earlier picture. A war last seen in
progress whose end has passed counts as finished. `GET /api/clans/:tag/history` answers the
recorded wars and weekends in brief and each member's attacks over the finished wars. A private
war log is noted, and only raids are recorded then.

League wars aren't in `currentwar`, so in the first 14 days of each month a visit also saves the
clan's league group (noting the clan's war league the first time a season is seen) and fetches
the season's wars that have news: those never seen, and those not seen finished whose end has
passed. That's about two looks per war a season, at most 20 league wars per run. The `/history`
answer lists each season in a line (place, league stars, wins), and `GET
/api/clans/:tag/history/league/:season` answers one in full, in the `/cwl` shape, with each
member's league attacks.

### Clan activity

Each visit also reads the clan's member list, and members' profiles are read in turn (up to eight
a visit, each about twice a day). From both, the `ClanHistory` object keeps each member's
counters (donations, war stars, attack wins, experience, career Clan Games points, Capital Gold
contributed, and the sum of their unit levels) and one row of them per day for about a year. A
counter that rose since the last look means the member played: that time is their last activity
(trophies don't count, since defences move them). The pure functions in `@cocoon/core`
(`activity.ts`) turn the daily rows into donation seasons (a fall in donations starts one), the
points of the last Clan Games (from the day before the 22nd to the end) and Capital Gold over 30
days. A member missing from the list has left. `GET /api/clans/:tag/activity` answers all of it.

A run makes at most 45 API calls, under Workers Free's 50 subrequests: wars and member lists
first, then raid weekends, the league, and profiles with whatever is left.

## Packages

| Package             | Depends on       | Notes                                                     |
| ------------------- | ---------------- | --------------------------------------------------------- |
| `@cocoon/core`      | zod              | Tags, durations, builder scheduler, village export parser |
| `@cocoon/coc-api`   | core, zod        | Typed official-API client; validates responses            |
| `@cocoon/game-data` | zod              | Static data schemas; generated bundles later              |
| `@cocoon/assets`    | zod              | Icon extraction from game files, icon lookup              |
| `cocoon` (app)      | all of the above | Worker + SPA                                              |

Packages export TypeScript source directly (`"exports": "./src/index.ts"`); Vite and Wrangler
bundle them, so there is no per-package build step.

## The app (`apps/cocoon/src/client`)

| Folder / file      | What it holds                                                                          |
| ------------------ | -------------------------------------------------------------------------------------- |
| `router.tsx`       | Routes (TanStack Router, defined in code): `/`, `/villages/$slug`, `/players[/$tag]`   |
| `pages/`           | One component per route, plus `AppShell` (header, nav, footer)                         |
| `planner/`         | The planner: settings form, section tabs (`?view=`), cards and the timeline            |
| `components/`      | Pieces shared by pages (village import, sample village)                                |
| `ui/`              | Cocoon's UI kit: small components on Base UI, styled with the theme tokens             |
| `villages.ts`      | Saved villages and their plan settings (Zustand, persisted, validated on load)         |
| `deviceStorage.ts` | Where every saved store is kept: follows other open tabs, reports failed saves           |
| `villageNames.ts`  | Player names for saved villages, looked up by tag; local, never synced                 |
| `equipmentPlan.ts` | An equipment ore plan per saved village (Zustand, persisted, validated on load)        |
| `backup.ts`        | Backup files: what they hold, and what restoring one would change (pure, then applied) |
| `theme.ts`         | The light / dark / system theme choice (Zustand, persisted)                            |

- **UI kit.** Pages use `ui/` components rather than raw form elements: Base UI handles keyboard,
  focus and screen-reader behaviour, and the look lives in one place. Import each component from
  its own file (`../ui/Select`); there is deliberately no barrel file, so pages that are loaded
  lazily keep their components out of the first download.
- **Theme.** Colours are tokens in `styles.css` (`--color-*`); components use only token names.
  Each token is a `light-dark()` pair, so one set of class names serves both modes: the page
  follows the system unless the header's toggle sets `data-theme` on `<html>`. Chart series
  colours (`--color-series-*`) are validated for colour-blind separation in each mode.
- **Game look.** Headings, card titles and big numbers use the display font through the
  `text-game` utility (Lilita One with a small drop shadow; never bold it). Cards take an `icon`
  and a `tone` (accent, gold, elixir, sky, danger) that tints their header. Game colours (`gold`,
  `elixir`, `dark-elixir`, the ores) are for icons, chips and tints; text stays in `fg` / `muted`.
  Primary buttons are raised and press down; full meters turn gold and say "Max"; `hazard`
  stripes mark warnings. Animations use `motion-safe:` so reduced motion turns them off.
- **Layout.** From the `lg` breakpoint the village page puts the plan settings in a sticky
  sidebar; below it they fold into a disclosure. The plan's sections are tabs, and the open one
  is in the URL (`?view=timeline`), so it survives reloads and can be linked.
- **Game art.** `<GameIcon>` shows an item's or resource's icon at a level, or a placeholder
  while there's no art. Every icon is drawn from the game's own files at build time
  (`pnpm icons:extract`, cached in CI) and served by the app from `/game/`. No art is committed:
  only the game data's art names (see `packages/assets/README.md`).
- **Code splitting.** The village and player pages load on first visit; the game data bundle loads
  when a page first needs it. The sign-in dialog, account menu and the home page's dropdowns
  (`ui/LazySelect`) load on demand, so their popup code doesn't hold up the first paint.
- **Tests.** `test/` holds Worker tests (Workers runtime). `src/client/**/*.test.tsx` run in real
  Chromium through Vitest browser mode: component tests for the kit, and app flows through the
  router (`createAppRouter({ initialPath })`).

## Planned additions

- **Persistence:** villages are in localStorage (Zustand `persist`, validated on load); move to
  IndexedDB if saved data outgrows it.
- **Clan history:** alerts (a war starting, attacks left to make).
- **Layout engine:** a separate package run in a Web Worker; Rust → WASM if it needs the speed.
