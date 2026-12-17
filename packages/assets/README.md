# @cocoon/assets

Game art for Cocoon: icons for buildings, troops, spells, heroes, equipment and so on.

## Sources, in order of preference

1. **Supercell Fan Kit**: official renders published for fan projects.
2. **Official API**: league icons, clan badges and labels come as URLs in API responses. Use those
   URLs; don't copy the files here.
3. **Game files**: for icons the Fan Kit lacks (per-level art, for example). Only what the Fan Kit
   doesn't cover.

Never hotlink wiki images, and never use Supercell's logos or fonts for Cocoon's own branding.

## Pipeline (planned)

```
raw/ (gitignored)  →  resize, convert to WebP/AVIF, content-hash  →  manifest.json + files
```

- Raw files stay out of git: they're Supercell's, not MIT. See [NOTICE.md](NOTICE.md).
- Processed files are uploaded to R2 (or bundled at build time) and looked up through
  `iconUrl(manifest, key, level)`, keyed by the same `key` as `@cocoon/game-data`.
