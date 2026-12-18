# @cocoon/assets

Game art for Cocoon: icons for buildings, troops, spells, heroes, pets, equipment and resources.

## Sources, in order of preference

1. **Supercell Fan Kit**: official renders published for fan projects.
2. **Official API**: league icons, clan badges and labels come as URLs in API responses. Use those
   URLs; don't copy the files here.
3. **Game files**: for icons the Fan Kit lacks (per-level art, for example). Only what the Fan Kit
   doesn't cover.

Never hotlink wiki images, and never use Supercell's logos or fonts for Cocoon's own branding.

## How art reaches the app

```
raw/ (gitignored)  →  pnpm art:build  →  dist/art/ (gitignored)  →  pnpm art:upload  →  R2 bucket
                                                                                         ↓
                                     app  ←  /art/manifest.json, /art/<key>-<level>.<hash>.webp
```

Neither raw nor processed art is committed: it's Supercell's, not MIT (see [NOTICE.md](NOTICE.md)),
and a public repository full of it would be an asset pack. The Worker serves it from R2 instead
(`apps/cocoon/src/worker/art.ts`). Until the bucket exists, the manifest is empty and the app shows its
placeholder icons, so nothing depends on the art being there.

### 1. Put raw art in `raw/`

Name each image after the item's `key` in `@cocoon/game-data`, plus `@<level>` when the art
changes with level. Subfolders are fine.

```
raw/town-hall@14.png      Town Hall from level 14 (until another file starts a later level)
raw/town-hall@15.png
raw/barbarian-king.png    the same art at every level
raw/resource-gold.png     resources are resource-<name>: gold, elixir, dark-elixir, shiny-ore…
```

PNG, WebP or JPEG; transparent PNGs work best. Files that don't follow the naming are ignored,
and keys that aren't in the game data are listed and skipped.

### 2. Build

```sh
pnpm --filter @cocoon/assets art:build
```

Each image is trimmed of transparent edges, fitted into 192 × 192 and encoded as WebP. Its name
gets a hash of its content, so a changed image gets a new name and can be cached forever.
`dist/art/manifest.json` lists every file by key and level. The build also lists home village items
that have no art yet.

### 3. Upload (once the bucket exists)

```sh
pnpm --filter cocoon exec wrangler r2 bucket create cocoon-art   # once
pnpm --filter @cocoon/assets art:upload
```

Then uncomment the `r2_buckets` binding in `apps/cocoon/wrangler.jsonc` and deploy. Icons are
uploaded before the manifest, so the app never sees a manifest that names missing files.

## In the app

`useArt()` loads the manifest once per visit. `<GameIcon artKey level fallback />` shows the art,
or its fallback while there's no art for that item (or the image fails to load). `iconUrl()`
picks the closest lower level that has its own art.
