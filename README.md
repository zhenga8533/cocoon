# Cocoon

An unofficial Clash of Clans companion for growing a village from rushed to maxed: upgrade and
research planning, builder scheduling, calculators and base layouts.

**Live site: [cocoon.volc.workers.dev](https://cocoon.volc.workers.dev)**

> **Unofficial fan project.** This material is unofficial and is not endorsed by Supercell. For more
> information see [Supercell's Fan Content Policy](https://supercell.com/en/fan-content-policy/).
> Clash of Clans names, art and game data belong to Supercell and are not covered by this
> repository's MIT license.

## Status

Live and in use. What it does:

- **Planner:** import your village export (or try a made-up sample at any Town Hall) and plan up
  to any Town Hall, guardians included: progress per category, resources still to spend (and days of income), a
  builder / Laboratory / Pet House timeline with Town Hall upgrades, Gold Pass boosts, potions,
  your Builder's Apprentice and Lab Assistant, and income, supercharges on top of a building's top
  level, a rush check, and every upgrade left.
  The Builder Base gets its own plan up to any Builder Hall, with the Master Builder and O.T.T.O,
  the Star Laboratory, and the Clock Tower's free boosts and potions. Villages are saved in your browser, and synced across your devices
  once you sign in.
- **Do next:** every plan opens with what each free builder, the Laboratory and the Pet House should
  start now; with several villages, the home page lists who's free and what finishes next in all of
  them.
- **Backups:** save your villages, layouts and ore goals to a file and restore them in any browser;
  restoring never deletes anything, and the newer copy stays.
- **Upgrade tracker:** a saved village's timers keep running after the export, so the plan always
  starts from now. Mark upgrades started or finished early as you go, and the plan follows without
  a new export.
- **Lookups** through the official API (via the Worker proxy): a player's profile, army
  progress and rush check by tag, and a clan's profile, members, Town Hall mix, current war (with
  suggested next targets to copy into the clan chat), war log, Clan War League standings, raid
  weekends and Clan Capital progress (each district's hall, and the troops and spells those halls
  open, shown like a player's army) by tag or name
- **Sign-in:** prove a player account is yours with the API token from the game's settings
  (checked with Supercell, never stored); sessions live in a Durable Object
- **Home page:** signed in, your war (or league day) with the attacks you have left, the raid
  weekend and your season at a glance; every saved village shows its free builders and lab
- **Install it:** add Cocoon to your home screen or desktop; the planner and tools work offline,
  and an open app says when a new version is out
- **Clan history:** once a member signs in, Cocoon records the clan's wars, Clan War League
  seasons and raid weekends as they happen, past what the game keeps, with each member's attacks,
  stars and missed attacks
- **Clan activity:** from the same recording, when each member was last seen playing, their
  donations this season and last, their Clan Games points and the Capital Gold they contributed,
  and who left lately
- **Tools**, filled in from whichever saved village you pick: an army builder (army and Clan Castle against a Town Hall's room, super troops, squads
  and seasonal troops and spells included, shared by link or opened in the game), a spell calculator (Lightning and Earthquake
  mixes that destroy a building, after hero equipment such as Fireball or Giant Arrow), a wall
  calculator (gold and elixir to raise walls to a level, in either village), a loot calculator (what an attack can take
  from your village, by the attacker's Town Hall, and what each base pays in a clan war, linked
  from the opponents in a war), a gem calculator (gems to finish an upgrade early
  in either village, or to buy resources and ore, from the game's own price points), an equipment
  ore planner (shiny, glowy and starry
  ore to take each hero's equipment to a goal, and the weeks of clan wars and other income that
  takes) and a base layout editor (place each building, trap and wall your Town Hall allows on the
  44 by 44 map, saved in your browser and shared by link) with a coverage view: ground and air heat
  maps of where the defenses reach, range rings, defense modes, which way Air Sweepers and
  Firespitters face, and the buildings fewest defenses protect, plus a generator for a starting base
  at any Town Hall. Builder Base layouts work the same way, each stage on its own map from Builder
  Hall 6, held to the game's limits for each stage. The editor has undo and redo, right-click to
  remove and Alt-click to pick up a piece's kind, and keeps the game's own link to a base (from
  Copy Layout Link) to open it in the game
- The game data pipeline (`pnpm data:fetch`, `pnpm data:extract`) and a bundle extracted from
  the newest game version, refreshed automatically

See [docs/ROADMAP.md](docs/ROADMAP.md) for how each part was built up.

## Stack

| Layer      | Choice                                                                      |
| ---------- | --------------------------------------------------------------------------- |
| Client     | React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query                 |
| Server     | Cloudflare Worker (Hono) serving the SPA and proxying `/api/*`              |
| Validation | Zod schemas shared by the client, Worker and data pipeline                  |
| Tooling    | pnpm workspaces, Biome (lint + format), Vitest, `@cloudflare/vitest-plugin` |

## Repository layout

```
apps/cocoon/          Deployable Worker: src/worker (API), src/client (SPA), src/shared, test/
packages/core/        Pure domain logic: planner, builder scheduler, village export parser, tags
packages/coc-api/     Typed client for the official Clash of Clans API
packages/game-data/   Static game data: schemas, extraction pipeline, generated bundle
packages/assets/      Icons drawn from the game files at build time; licensing
docs/                 Architecture, data sources, roadmap
```

## Development

Requires Node 22+ and pnpm 10.

```bash
pnpm install
pnpm dev          # http://localhost:5173
pnpm lint         # Biome
pnpm typecheck
pnpm test
```

Player and clan lookups need an API token. Create a key at
[developer.clashofclans.com](https://developer.clashofclans.com), whitelisting the IP of the proxy in
`apps/cocoon/wrangler.jsonc` (see [docs/DATA-SOURCES.md](docs/DATA-SOURCES.md)), then:

```bash
cp apps/cocoon/.dev.vars.example apps/cocoon/.dev.vars   # and fill in COC_API_TOKEN
```

## Deployment

CI deploys every merge to `main` to [cocoon.volc.workers.dev](https://cocoon.volc.workers.dev) on
Cloudflare. A fork deploys once it's enabled; everything is set in the GitHub repository (Settings → Secrets and variables →
Actions):

1. Add the repository secrets `CLOUDFLARE_API_TOKEN` (a Cloudflare token from the "Edit Cloudflare
   Workers" template) and `CLOUDFLARE_ACCOUNT_ID`.
2. Optionally add `COC_API_TOKEN`: a key from developer.clashofclans.com for the RoyaleAPI proxy
   IP `45.79.218.79`. Each deploy uploads it as a Worker secret. Without it, lookups answer
   "not configured" and everything else works.
3. Set the repository variable `DEPLOY_ENABLED` to `true`.

To change the key, update the GitHub secret and re-run the latest CI run on `main`. For local
development, put it in `apps/cocoon/.dev.vars` (see `.dev.vars.example`).

## License

[MIT](LICENSE) for the code. Supercell content is used under their Fan Content Policy; see
[packages/assets/NOTICE.md](packages/assets/NOTICE.md).
