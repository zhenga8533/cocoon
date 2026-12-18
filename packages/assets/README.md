# @cocoon/assets

Game art for Cocoon: icons for buildings, troops, spells, heroes, pets, equipment and resources.

**No art is committed to this repository.** It's Supercell's, not MIT (see [NOTICE.md](NOTICE.md)).
Art comes from two places:

| Items                                   | Source                                               | How                                    |
| --------------------------------------- | ---------------------------------------------------- | -------------------------------------- |
| Troops, spells, heroes, pets, equipment | The game's own files (`sc/ui.sc`)                    | Drawn at build time, served by the app |
| Buildings, traps, resources (for now)   | [Supercell's Fan Kit](https://fankit.supercell.com/) | Linked on the Fan Kit's CDN            |

The app prefers the game's icon and falls back to Fan Kit art, then to a placeholder.

## Icons from the game files

```sh
pnpm icons:extract
```

The game's data files name each item's icon: `characters.csv` has `IconSWF = sc/ui.sc` and
`IconExportName = icon_unit_barbarian`, and so on for spells, heroes, pets and equipment. The
game-data pipeline copies those names into each item's `icon` field. This script:

1. downloads the `.sc` files those icons are in, for the game version of the game-data bundle
   (`game-assets.clashofclans.com/<fingerprint>/sc/ui.sc`, kept in `raw/`, gitignored);
2. draws each icon (`pipeline/sc.ts` reads the file, `pipeline/astc.ts` decodes its textures,
   `pipeline/render.ts` draws the first frame of the exported clip);
3. writes `icons/<key>.<hash>.webp` (128 px) and `icons.json` into `apps/cocoon/public/game/`,
   gitignored.

CI runs it before every build. Its output only depends on the game data and this pipeline, so it
is cached on them: a normal build reuses the last icons, and a game data update draws new ones.
New items get icons with no extra work, as long as they are in the game data.

A single icon that can't be drawn is reported and left out (the app falls back for it). Anything
that would make every icon wrong, such as a new file format or texture blocks that don't decode,
stops the run.

### The `.sc` format

`.sc` files are Supercell's Flash-like UI bundles: shapes (textured triangle strips), movie clips
that place shapes and other clips with a matrix and a colour transform, and textures. Version 6
(the current one) is a FlatBuffers header and a zstd body; textures are ASTC 4×4 in KTX
containers. The reader follows [sc-workshop/SupercellFlash](https://github.com/sc-workshop/SupercellFlash)
(MIT); the ASTC decoder follows the Khronos Data Format Specification.

What the drawing leaves out:

- **Text fields**, and **children with an instance name** (`bounds`, `alt_mode`,
  `hero_health_bar`...): names are how the game's code finds what it fills in or toggles at run
  time, such as level labels and health bars. The art itself is unnamed.
- **Masks**, and blend modes other than normal, screen and add, aren't supported. The script
  reports them; no current icon uses them.

Tests in `pipeline/test/` build small made-up `.sc` files, so they need none of Supercell's files.

## Fan Kit art

[Supercell's Fan Kit](https://fankit.supercell.com/) is the art Supercell publishes for fan
projects. The app links to each image on the Fan Kit's CDN (`media.ffycdn.net`). The only thing
committed is [`data/fankit.json`](data/fankit.json): for each item, the levels that have their own
image, each mapped to that image's file name on the CDN.

```json
{
  "version": 1,
  "icons": { "cannon": { "1": "AbC123.png", "2": "DeF456.png" }, "lassi": { "0": "GhI789.png" } }
}
```

Level `0` means the image isn't of one particular level, such as a troop's icon.

Other sources stay as they are:

- **Official API**: league icons and clan badges come as URLs in API responses. Use those URLs.
- Never hotlink wiki images. Never use Supercell's logos or fonts for Cocoon's own branding.

### Keeping the map up to date

```sh
pnpm fankit:sync
```

This reads the Fan Kit's public listing of Clash of Clans images, matches each title to an item
and level, and rewrites `data/fankit.json` if anything changed. Add `--check` to only report
whether it would change. The **Sync Fan Kit art** workflow runs it every Monday. When the map
changes, the workflow commits it to `main`, which deploys.

The sync stops without writing if far fewer items match than before. That protects the map from
a broken listing.

#### How titles are matched

Fan Kit titles are written by hand, but most follow a few patterns:

| Title                                  | Item and level      |
| -------------------------------------- | ------------------- |
| `Building_HV_Archer_Tower_level_12`    | archer-tower, 12    |
| `Building_HV_Bomb_level_3&4`           | bomb, 3 (and so 4)  |
| `Troop_HV_Goblin_lvl10`, `golem_lvl16` | goblin 10, golem 16 |
| `Icon_HV_Spell_Lightning_new`          | lightning-spell, 0  |
| `Hero_Equipment_BK_Rage_Vial`          | rage-vial, 0        |
| `Icon_HV_Resource_Gold_1`              | resource-gold, 0    |

[`fankit/match.ts`](fankit/match.ts) has the matching logic, with tests in `test/match.test.ts`.
[`fankit/rules.ts`](fankit/rules.ts) lists the exceptions: allowed prefixes and suffixes,
aliases, and special titles.

Each image is matched in four steps:

1. The words before the name must be a known prefix. This drops the builder base (`_BB_`), the
   clan capital (`_CC_`), skins, event renders and Multi-/Merged- variants of other items.
2. The name must be the item's name, or one of its aliases.
3. A level comes only after `level` or `lvl`. A bare trailing number is a variant (`_2`).
4. Any word after the level that isn't listed rules the image out (`_empty`, `_marketing`...).

When several images fit the same item and level, the closest to a plain image wins. Next comes
one that isn't tiny, then one that's bigger.

## In the app

`useArt()` loads both sources once: `/game/icons.json` (fetched; missing in local development
unless you ran `pnpm icons:extract`) and `data/fankit.json` (its own small chunk).
`<GameIcon artKey level px fallback />` shows the art, or the fallback while there's none or the
image fails to load.

`artUrl()` picks, in order:

- the game's icon, served from the app (`/game/icons/…`, cached for a year: names change with
  content);
- else Fan Kit art: the closest lower level that has its own image, or else the first image there
  is, as WebP at one of a few widths, sharp at `px` on a 2× screen. Fan Kit images load with
  `referrerPolicy="no-referrer"`, so page URLs (which hold player tags) aren't sent to the CDN.
