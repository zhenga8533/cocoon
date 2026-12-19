# @cocoon/game-data

Static Clash of Clans data (costs, upgrade times, hall requirements, sizes, max counts) as one
validated JSON bundle per game version: `data/game-data.json`.

- `src/`: Zod schemas and helpers. Browser-safe; this is what the app imports.
- `pipeline/`: Node-only scripts that build the bundle from the game's own data files.
- `test/`: pipeline tests against a small made-up game in the real files' format.

## Updating the data

After a game update, either run the **Update game data** workflow on GitHub (it opens a pull
request), or locally:

```bash
pnpm data:fetch --fingerprint <sha>   # downloads into packages/game-data/raw/<sha>/ (gitignored)
pnpm data:extract                     # writes packages/game-data/data/game-data.json
```

The fingerprint is the `sha` in `assets/fingerprint.json` inside the game's app package. It names
the content version; files are served at `game-assets.clashofclans.com/<sha>/<path>`.

## How the pipeline works

1. **fetch**: downloads `fingerprint.json` and the files listed in `pipeline/files.ts`, untouched.
2. **decode**: strips the `Sig:` signature header if present, then decompresses Supercell's LZMA
   variant (what the CDN serves today) or zstd. Anything else, such as LZHAM, raises
   `UnsupportedCompressionError` rather than guessing.
3. **parse**: Supercell CSVs have a column row and a type row; a row with a name starts an entry,
   and the unnamed rows below it are its further levels.
4. **normalise**: maps entries to `Upgradable` items and validates the bundle with Zod. Unknown
   resources, mismatched levels and duplicate keys fail the run; anything skipped is reported as
   a warning.

### Conventions in the bundle

- **ids** are the game's global ids (`class base + row`), the same numbers as the `data` field of
  the in-game village export, so imported villages map straight onto items.
- **Every level holds the cost and time of reaching it.** Buildings and traps already work that
  way in the source; research items (troops, spells, heroes, pets, equipment) store the cost of
  the _next_ level on each row, so the pipeline shifts them. Level 1 of a research item is its
  unlock and costs nothing.
- **`hallLevel`** is the Town Hall (Builder Hall for builder base items) needed for that level.
  For research it is derived from the Laboratory, Star Laboratory, Blacksmith or Pet House level
  the row requires, and never goes down from one level to the next.
- **`countByHall`** comes from `townhall_levels.csv`; a blank cell repeats the level below.
- **`icon`** (troops, spells, heroes, pets, equipment) names the item's icon in the game files:
  `{ file: "sc/ui.sc", name: "icon_unit_barbarian" }`, from `IconSWF` and `IconExportName`.
  `@cocoon/assets` draws the icons from it at build time.
- **`art`** (each level of a building or trap) names how the village shows it at that level:
  `{ file: "sc/buildings.sc", name: "basic_turret_lvl21", base: "basic_cannon_lvl11_base" }`, from
  `SWF`, `ExportName` and `ExportNameBase` (blank cells repeat the row above). `base` is the ground
  drawn underneath, kept in `sc/building_bases.sc`.
- **`boosts`** (potion strength and length) come from the `BOOSTER_*` rows of `globals.csv`.

Skipped for now: super and seasonal troops, guardians, supercharges, Town Hall weapons, clan
capital, decorations and obstacles.

## Licensing

The game data is Supercell's, used under their Fan Content Policy, and is not covered by this
repository's MIT license. See [../assets/NOTICE.md](../assets/NOTICE.md). The pipeline's file
layout knowledge follows [coc.py](https://github.com/mathsman5133/coc.py)'s static data updater
(MIT).
