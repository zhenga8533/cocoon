# Data sources

| Data                                                                             | Source                                             | Notes                                                                           |
| -------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------- |
| Player profile; troop, spell, hero and equipment levels; clans, wars, CWL, raids | [Official API](https://developer.clashofclans.com) | Keys are locked to whitelisted IPs; no CORS. Called only from the Worker.       |
| Building, trap and wall levels                                                   | In-game village export (copied from Settings)      | The API doesn't return these. Parsed by `parseVillageExport` in `@cocoon/core`. |
| Static data: costs, times, HP, DPS, sizes, hall limits                           | Game CSV files from the app package                | Extracted into `@cocoon/game-data` bundles (pipeline still to build).           |
| Cross-checks                                                                     | Fandom wiki, coc.py's static data                  | Check licenses before copying anything (wiki text is CC BY-SA).                 |
| Account ownership                                                                | API `POST /players/{tag}/verifytoken`              | Player enters the API token from in-game settings. No passwords.                |

## API key and proxy

Cloudflare Workers have no fixed outbound IP, so `COC_API_BASE_URL` points at RoyaleAPI's
community proxy, and the API key is created with the proxy's published IP whitelisted. Check the
proxy's current host and IP when creating the key. To drop the third-party dependency later, run a
small forwarding proxy on a host with a static IP and change `COC_API_BASE_URL`.

## Village export

The export's exact shape is not documented. The schema in `packages/core/src/villageExport.ts` is
deliberately loose and keeps unknown fields. Before relying on more fields, add a few anonymised
real exports to `packages/core/test/fixtures/` and tighten the schema against them.

## Game data pipeline (to build)

1. Put the raw CSVs in `packages/game-data/raw/` (gitignored).
2. A script decompresses and parses them, maps rows to `Upgradable` items and validates the
   bundle against `GameDataBundle`.
3. The generated JSON is committed, so each game update is a reviewable diff.
