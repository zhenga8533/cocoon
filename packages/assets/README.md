# @cocoon/assets

Game art for Cocoon: icons for buildings, troops, spells, heroes, pets, equipment and resources.

**No art is committed to this repository.** It's Supercell's, not MIT (see [NOTICE.md](NOTICE.md)).
Every icon is drawn from the game's own files at build time and served by the app:

| Items                                              | Game file                             |
| -------------------------------------------------- | ------------------------------------- |
| Troops, spells, heroes, pets, equipment, resources | `sc/ui.sc`                            |
| Clan Capital troops and spells                     | `sc/ui.sc`                            |
| Seasonal troops and spells                         | `sc/ui.sc`                            |
| Buildings and traps, at every level                | `sc/buildings.sc`, `sc/buildings2.sc` |

## Icons from the game files

```sh
pnpm icons:extract
```

The game's data files say where each item's art is, and the game-data pipeline copies that into
the bundle:

- Research items name an icon: `characters.csv` has `IconSWF = sc/ui.sc` and
  `IconExportName = icon_unit_barbarian`, and so on for spells, heroes, pets and equipment. It
  becomes the item's `icon`. `resources.csv` does the same for resources (`resourceIcons`), and
  `capital_characters.csv` and `capital_spells.csv` for the Clan Capital's troops and spells
  (`capital.units`, keyed `capital-<name>` apart from home troops of the same name).
- Buildings and traps name, per level, the art the village shows: `SWF = sc/buildings.sc`,
  `ExportName = basic_turret_lvl21`, and for buildings the ground drawn under it,
  `ExportNameBase = basic_cannon_lvl11_base`, kept in `sc/building_bases.sc`. It becomes each
  level's `art`.

This script:

1. downloads the `.sc` files that art is in, and the `.sctx` texture files they use, for the game
   version of the game-data bundle, kept in `raw/` (gitignored). `pipeline/gameFiles.ts` finds
   them: older versions serve them as they are
   (`game-assets.clashofclans.com/<fingerprint>/sc/ui.sc`); newer ones pack nearly every file
   into `base-attachments/<hash>.scattachment`, each a short header naming the file it holds
   (`source_assets:/sc/ui.sc`) followed by the file. The first time a file isn't served directly,
   the attachment headers are indexed with range requests (about 5,000, a few seconds);
2. draws each icon (`pipeline/sc.ts` reads the file, `pipeline/sctx.ts` its texture files,
   `pipeline/astc.ts` decodes textures, `pipeline/render.ts` draws the exported clips, base first);
3. writes `icons/<key>.<hash>.webp` (128 px) and `icons.json` into `apps/cocoon/public/game/`,
   gitignored. `icons.json` lists, for each item, the levels whose icon changes (troops and the
   like have one, at level 1):

   ```json
   {
     "version": 2,
     "fingerprint": "475cb6a2…",
     "icons": { "cannon": { "1": "icons/cannon.3f2a….webp", "2": "icons/cannon.9b1c….webp" } }
   }
   ```

A full run draws about 1,000 icons in a minute or two, plus downloading about 100 MB of game
files.

CI runs it before every build. Its output only depends on the game data and this pipeline, so it
is cached on them: a normal build reuses the last icons, and a game data update draws new ones.
New items get icons with no extra work, as long as they are in the game data.

A single icon that can't be drawn is reported and left out (the app falls back for it). Anything
that would make every icon wrong, such as a new file format or texture blocks that don't decode,
stops the run.

### The `.sc` format

`.sc` files are Supercell's Flash-like UI bundles: shapes (textured triangle strips), movie clips
that place shapes and other clips with a matrix and a colour transform, and textures. Version 6
(the current one) is a FlatBuffers header and a zstd body. Textures are ASTC, either inside the
file in KTX containers (older versions' `ui.sc`) or in separate `.sctx` files next to it
(`ui_0.sctx`, `buildings_0.sctx`...), whose data starts on a 16-byte boundary.
The readers follow [sc-workshop/SupercellFlash](https://github.com/sc-workshop/SupercellFlash) and
[sc-workshop/SupercellTexture](https://github.com/sc-workshop/SupercellTexture) (MIT); the ASTC
decoder follows the Khronos Data Format Specification.

Each clip is drawn at its first frame, except intro animations: an export whose named part starts
faded out (an equipment icon's `gear_icon`, growing in behind a sparkle) is drawn at its last
frame, where it comes to rest. Children with an instance name are parts the game's code
finds and changes at run time; they're drawn as they are, except for a short list of the game's
own layer names in `pipeline/render.ts` (`LAYER_RULES`):

- **Hidden**: run-time UI and effects, such as `progress_bar`, `hero_health_bar`, `gearup` (the
  lever shown while upgrading), `builder_out`, smoke and `effect_*`.
- **Drawn at their last frame**: how full a storage is (`resource`, `CoinsFrontFull`...), so
  storages look full rather than empty.

These names are shared by every item that has the part, so new items need no new rules. A few
clips exist only as numbered variants that the game picks from at run time (`push_trap_lvl10_idle_1`,
`_2`...); the first stands in for them.

What the drawing leaves out:

- **Text fields**: level labels, clan names and the like.
- **Masks**, and blend modes other than normal, multiply, screen and add, aren't supported. The
  script reports them; no current icon uses them.

Tests in `pipeline/test/` build small made-up `.sc` files, so they need none of Supercell's files.

## Other art

- **Official API**: league icons and clan badges come as URLs in API responses. Use those URLs.
- Never hotlink wiki images. Never use Supercell's logos or fonts for Cocoon's own branding.

## In the app

`useArt()` fetches `/game/icons.json` once (missing in local development unless you ran
`pnpm icons:extract`). `<GameIcon artKey level fallback />` shows the icon, or the fallback while
there's none or the image fails to load. `artUrl()` picks the icon of the closest level at or
below `level` (or the lowest there is), served from `/game/icons/…` and cached for a year: file
names change with their content.
