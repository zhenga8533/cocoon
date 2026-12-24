# @cocoon/game-data

Static Clash of Clans data (costs, upgrade times, hall requirements, sizes, max counts) as one
validated JSON bundle per game version: `data/game-data.json`.

- `src/`: Zod schemas and helpers. Browser-safe; this is what the app imports.
- `pipeline/`: Node-only scripts that build the bundle from the game's own data files.
- `test/`: pipeline tests against a small made-up game in the real files' format.

## Updating the data

Nothing to do by hand. The **Update game data** workflow runs daily:

1. It finds which content the newest Android app ships with: the `sha` (fingerprint) and
   `version` in the app package's `assets/fingerprint.json`. The package comes from APKPure, and
   only that one file is read out of it with HTTP range requests, a few megabytes of the 1 GB app
   (`pipeline/release.ts`; `pnpm data:check` does the same locally).
2. When that content is newer than the bundle's `gameVersion`, it downloads the new version's
   files, rebuilds the bundle and opens a pull request with the diff.
3. It runs CI on the pull request (which also redraws the icons, as they're cached on the bundle)
   and merges it once CI passes, then starts CI on `main`, which deploys.
4. If any step fails, it opens an issue (or comments on the open one) linking the run. The next
   successful update closes it.

It can also be run from the Actions tab, optionally with a fingerprint to take instead of the
newest app's. Content patches the game downloads between app releases aren't in any app package,
so they arrive with the next app release.

Or locally:

```bash
pnpm data:fetch --fingerprint <sha>          # downloads into packages/game-data/raw/<sha>/ (gitignored)
pnpm data:extract --app-version <x.y.z>      # writes packages/game-data/data/game-data.json
```

Files are served at `game-assets.clashofclans.com/<sha>/<path>`.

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

- **ids** are the game's global ids, the same numbers as the `data` field of the in-game village
  export, so imported villages map straight onto items. Files with a `GlobalID` column (buildings,
  troops, traps and spells, which are no longer in id order) state them; in the others an entry's
  id is its file's class base plus its row.
- **Helpers** (`helpers`) are the Builder's Apprentice and Lab Assistant from
  `logic/villager_apprentices.csv`: per level, the Town Hall it needs, how long a stint lasts and
  its multiplier (the upgrade runs `1 + multiplier` times as fast), resting
  `VILLAGERS_COOLDOWN_TIME` between stints. Ids are `93000000 + row`, as in the export's `helpers`.
- **Gem prices** (`gemPrices`) come from the `*_DIAMOND_COST*` rows of `logic/globals.csv`: time
  from `SPEED_UP_DIAMOND_COST_<n>_<unit>` (`VILLAGE2_` for the Builder Base), resources from
  `<resource>_DIAMOND_COST_<amount>` (`RESOURCE` is gold and elixir, `VILLAGE2_RESOURCE` the
  Builder Base's, then dark elixir and the three ores; a bare `_DIAMOND_COST` is the price of one).
  The game states only these points; the app prices amounts between them along a straight line.
- **The Clock Tower** (`clockTower`) comes from `logic/globals.csv`: `CLOCK_TOWER_BOOST_MULTIPLIER`
  (the speed), `CLOCK_TOWER_BOOST_MINS` (one row per Clock Tower level), the rest after a boost
  (`CLOCK_TOWER_BOOST_COOLDOWN_MINS`) and a Clock Tower Potion's length
  (`BOOSTER_CLOCKTOWER_DURATION`).
- **Supercharges** (`supercharges` on a building) come from `logic/mini_levels.csv`: each row's
  `TargetBuilding` is a `buildings.csv` row name (or a global id), `Level` the supercharge's
  number and `RequiredTownHallLevel` the Town Hall it needs; empty cells repeat the row above.
  A supercharge needing a Town Hall the game doesn't have yet is left out with a warning.
- **Merges** (`merges` on a level) come from the `MergeRequirement` column of
  `logic/buildings.csv`: `;`-separated `Name:level:geared` entries on the row of the level that
  merges them, such as two level 21 Archer Towers into a Multi-Archer Tower's level 1, or the
  Eagle Artillery into the Town Hall's level 17. Repeats are counted; the geared-up flag isn't kept.
- **Guardians** (`kind: "guardian"`) come from `logic/guardians.csv`; their costs and times are in
  the `logic/upgrade_data.csv` track each one names. Nothing states which Town Hall unlocks one:
  it is taken to be the one its first upgrade needs.
- **Every level holds the cost and time of reaching it.** Buildings and traps already work that
  way in the source; research items (troops, spells, heroes, pets, equipment, guardians) store the cost of
  the _next_ level on each row, so the pipeline shifts them. The first level of a research item
  is its unlock and costs nothing.
- **Levels are numbered as the game numbers them.** Rows count up from 1, except where a
  `VisualLevel` column says otherwise: Builder Base troops unlocked later start higher (the Power
  P.E.K.K.A at 13), and so does the Battle Copter (15). Code that looks a level up by number
  should find it by `level`, not by its place in `levels`.
- **`hallLevel`** is the Town Hall (Builder Hall for builder base items) needed for that level.
  For research it is derived from the Laboratory, Star Laboratory, Blacksmith or Pet House level
  the row requires, and never goes down from one level to the next.
- **`requires`** (research, pets, equipment and home heroes) is that building level itself:
  `{ id: 1000009, level: 12 }` for a troop upgrade that needs Laboratory 12. Level 1 of a troop or
  spell needs its Barracks, Dark Barracks, Workshop or Spell Factory level, and heroes need a Hero
  Hall level. The planner makes each upgrade wait for it.
- **`storage`** (storages, the Town Hall, the Blacksmith and their Builder Base counterparts) is
  how much of each resource the building holds at that level, from the `MaxStored*` columns. The
  planner caps savings at the sum over owned buildings.
- **`countByHall`** comes from `townhall_levels.csv`; a blank cell repeats the level below.
- **`icon`** (troops, spells, heroes, pets, equipment) names the item's icon in the game files:
  `{ file: "sc/ui.sc", name: "icon_unit_barbarian" }`, from `IconSWF` and `IconExportName`.
  `@cocoon/assets` draws the icons from it at build time.
- **`art`** (each level of a building or trap) names how the village shows it at that level:
  `{ file: "sc/buildings.sc", name: "basic_turret_lvl21", base: "basic_cannon_lvl11_base" }`, from
  `SWF`, `ExportName` and `ExportNameBase` (blank cells repeat the row above). `base` is the ground
  drawn underneath, kept in `sc/building_bases.sc`.
- **`boosts`** (potion strength and length) come from the `BOOSTER_*` rows of `globals.csv`.
- **`housingSpace`** (troops and spells) is the army room one takes, from level 1's
  `HousingSpace`. A level that states another carries its own `housingSpace` (some squads shrink at
  level 3). `donatable: false` marks what can't go in a Clan Castle (`DisableDonate`).
- **`capacity`** (each level of an Army Camp, Spell Factory, Dark Spell Factory, Workshop or Clan
  Castle) is the room it gives: `troops` from `HousingSpace`, `spells` from `HousingSpaceAlt` and
  `siegeMachines` from `HousingSpaceSiege`. Blank cells repeat the row above.
- **`spellDamage`** (each level of a damaging spell) is `{ hits, damage?, buildingPermil? }`:
  `NumberOfHits`, `Damage` (negative heals) and `BuildingDamagePermil`, the thousandths of a
  building's maximum hitpoints each hit takes (Earthquake). Blank cells repeat the level below.
- **`superTroopBoosts`** lists the super troops, which are timed boosts rather than upgrades:
  each one's id, name, icon and housing from its row in `characters.csv`, and from
  `super_licences.csv` the troop it boosts (`original`) and the level that troop needs
  (`minOriginalLevel`). `minHallLevel` and `maxActive` (how many can be boosted at once) come from
  `MIN_TH_LEVEL_FOR_SUPER_LICENCES` and `MAX_ACTIVE_SUPER_LICENCES` in `globals.csv`.
- **`strikeDamage`** (each level of hero equipment whose ability strikes a building once, such as
  Fireball or Giant Arrow) is the hitpoints that hit takes off. Each equipment level names its
  ability level in `special_abilities.csv` (`MainAbilities`, `MainAbilityLevels`); an ability
  counts as a strike when the player taps it once (`ActiveAfterPlayerInput`, `MaxActivations` 1)
  and it fires a projectile (`ProjectileOnActivation`) at a building (`PreferedTargetBuildingClass`).
  Its `Damage` is the hit; blank cells repeat the level below.
- **`attack`** (defenses) is how a building attacks, from its first row: `range` and `minRange` in
  tiles (`AttackRange` and `MinAttackRange` are in hundredths of a tile), `air` and `ground`
  (`AirTargets`, `GroundTargets`), `coneDegrees` for one that fires in an arc
  (`TargetingConeAngle`) with `aimStepDegrees`, how far each turn of it goes (`AimRotateStep`),
  and the mode's `name` (`NormalModeTID`). `alternate` is the mode a player
  can switch it to (`AltAttackMode`, `AltAttackRange`, `AltAirTargets`, `AltGroundTargets`,
  `AlternateModeTID`), with `gearUp` when it takes a geared-up building (`GearUpBuilding`). The
  Town Hall's weapon is on its levels instead: each level's `Weapon` names a row of `weapons.csv`,
  read the same way; weapons that only heal (`OnlyHealDamagedTargets`) are left out.
- **`loot`** holds the loot rules: per Town Hall, the percent and cap of storage loot
  (`ResourceStorageLoot*` and `DarkElixirStorageLoot*` in `townhall_levels.csv`) and the most a base
  pays in a clan war (`WarPrizeResourceCap` and `WarPrizeDarkElixirCap`); the share of
  collectors and drills (`RESOURCE_PRODUCTION_LOOT_PERCENTAGE*`); and `hallDifference`, the
  percent of loot by the attacker's Town Hall minus the defender's (`LOOT_MULTIPLIER_BY_TH_DIFF`,
  from four below to four above).
- **`warOre`** holds the most of each ore one clan war pays a player, by Town Hall
  (`WarPrize*OreCap` in `townhall_levels.csv`, blank cells repeating the hall below), and the
  percent of it paid for a win, draw or loss (`ALLIANCE_WAR_ORE_LOOT_BONUS_PERCENT_*`).
- Equipment records the `hero` that wears it (`AllowedCharacters`, by row name in `heroes.csv`)
  and its `rarity` (`Rarity`).
- **`builderBaseStages`** holds the Builder Base's stages (`bb_stages.csv`): for each stage and
  each Builder Hall level from the one stages start at, the most defenses (`Defenses`) and traps
  (`Traps`) it holds, and the most of each building named by a column (army camps, walls and so
  on). A blank cell repeats the row above. `defenses` lists the buildings that count as defenses
  (`BuildingClass` `Defense`). A building that stands in one stage only has a `stage` (the
  `Stage` column of `buildings.csv`): the Builder Hall in stage 1, O.T.T.O's Outpost in stage 2.

- **`capital`** holds the Clan Capital (`capital_*.csv`). `districts` come from
  `capital_districts.csv`: the id the clan API uses (`GlobalID`), the name, the Capital Hall level
  that opens it (`RequiredCapitalHallLevels`), and its hall, the Capital Hall or a District Hall,
  with its levels. `units` are the troops and spells, one per Barracks or Spell Factory
  (`ProductionBuilding`; later entries for the same building, such as defensive variants, are
  left out), each keyed `capital-<name>` (a Super Barbarian is also a home village super troop) with
  its `icon` (`IconSWF`, `IconExportName`). A unit's level is its building's (`BarrackLevel`; spells and squads follow the building
  level by level), and a building level needs the hall level in its `TownHallLevel` column. Which
  district a building stands in comes from the district's starting layout, the JSON file its
  `Json` column names (fetched with the other files; it isn't in `fingerprint.json`): either among
  its `buildings`, from the start, or in one of its `compounds`, a ruin in `capital_ruins.csv` the
  clan repairs once the hall reaches its `RequiredHallLevel`. So `hallLevels` gives, for each unit
  level, the district hall level it needs.

- **`seasonalTroops`** lists the troops and spells the game turns on for an event
  (`EnabledByCalendar` in `characters.csv` and `spells.csv`). They aren't researched: a Town Hall
  uses the highest level it reaches. `hallLevels` gives, for each level, the Town Hall that gets
  it: the row's `UpgradeLevelByTH`, raised to `UnlockByTH` (the lowest hall that can use it at
  all), blank cells repeating the level below. Levels that need a hall past the last one are
  dropped. Each has its id, name, icon and `housingSpace` like any troop. Left out: placeholders
  the game can't train (`DisableProduction`), and copies under a name that is already taken,
  such as a troop's defensive copy or an event version of a troop that is now a regular one.

Skipped for now: Clan Capital buildings and defenses, decorations and obstacles.

## Licensing

The game data is Supercell's, used under their Fan Content Policy, and is not covered by this
repository's MIT license. See [../assets/NOTICE.md](../assets/NOTICE.md). The pipeline's file
layout knowledge follows [coc.py](https://github.com/mathsman5133/coc.py)'s static data updater
(MIT).
