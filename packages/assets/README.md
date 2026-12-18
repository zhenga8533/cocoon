# @cocoon/assets

Game art for Cocoon: icons for buildings, troops, spells, heroes, pets, equipment and resources.

## Where the art comes from

All of it comes from [Supercell's Fan Kit](https://fankit.supercell.com/),
the art Supercell publishes for fan projects. The app links to each image on the Fan Kit's CDN
(`media.ffycdn.net`). **No art is copied into this repository or hosted by Cocoon.** It's
Supercell's, not MIT (see [NOTICE.md](NOTICE.md)).

The only thing committed here is [`data/fankit.json`](data/fankit.json): for each item, the levels
that have their own image, each mapped to that image's file name on the CDN.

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

## Keeping the map up to date

```sh
pnpm fankit:sync
```

This reads the Fan Kit's public listing of Clash of Clans images, matches each title to an item
and level, and rewrites `data/fankit.json` if anything changed. Add `--check` to only report
whether it would change. The **Sync Fan Kit art** workflow runs it every Monday. When the map
changes, the workflow commits it to `main`, which deploys.

The sync stops without writing if far fewer items match than before. That protects the map from
a broken listing.

### How titles are matched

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

The sync ends by listing items with no art. If the Fan Kit has an image for one under an odd
title, add an alias or a special title to `rules.ts`, add a test, and rerun the sync.

## In the app

The app loads `data/fankit.json` as its own small chunk. `useArt()` gives the map.
`<GameIcon artKey level px fallback />` shows the art, or the fallback while there's no art for the
item or the image fails to load.

`iconUrl()` picks an image in this order:

- the closest lower level that has its own image;
- otherwise the first image there is.

It asks the CDN for WebP at one of a few widths, sharp at `px` on a 2× screen. Images load with
`referrerPolicy="no-referrer"`, so page URLs (which hold player tags) aren't sent to the CDN.
