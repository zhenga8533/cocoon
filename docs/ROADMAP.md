# Roadmap

1. **Foundations** (done): monorepo, Worker API proxy, player lookup, village export import,
   builder scheduler, CI.
2. **Game data** (pipeline built; updated automatically each day from the newest app's
   content):
   CSV extraction pipeline → validated `@cocoon/game-data` bundle, with super troops, Town Hall
   weapons, guardians, supercharges, seasonal troops and spells, and the Clan Capital's districts,
   troops and spells. Ids follow the files' `GlobalID` column where there is one, checked
   against public Town Hall 18 village exports.
3. **Planner** (v2 done): saved villages; remaining cost, time and progress per category up to
   any Town Hall, with each Town Hall upgrade scheduled ("max first" or "rush"); one builder,
   Laboratory and Pet House schedule sharing a wallet (storage + daily income); Gold Pass time
   boosts and potions; a rush check against the Town Hall below; research, pets and heroes wait
   for the Laboratory, Pet House or Hero Hall level they need; savings stop at what storages
   hold; Books and Hammers go to the longest upgrades they can do; an upgrade tracker keeps the
   village current between exports; guardians (Longshot, Smasher, Logger) take a builder, like
   heroes; the Builder's Apprentice and Lab Assistant work every day they can, at the export's
   level or one picked in the plan's settings; wall levels that take gold or elixir are totalled
   apart in both villages;
   the Builder Base has a plan and tracker of its own (Builder Hall, Master Builder and O.T.T.O,
   Star Laboratory), with the Clock Tower's free boost each time it's ready and Clock Tower
   Potions; supercharges go on top of a building's top level at the target Town Hall, after any
   new level (which clears them), and Books and Hammers leave them to the builders; merged buildings
   (Multi-Archer Tower, Ricochet Cannon and so on, and the Town Hall taking the Eagle Artillery)
   take the copies they're made from, waiting for them to reach the level the merge needs; the
   timeline marks the boosts a plan counts on (potions, helpers' stints, the Clock Tower's boosts);
   each plan opens with what every free worker should start, and the home page sums up all villages. Checked
   against a real village export.
4. **Calculators** (done), filled in from the saved village picked at the top and linked from its
   page: an army builder that counts an army and Clan Castle against a Town
   Hall's room, with super troops (two kinds boosted at most), squads (which can't go in a Clan Castle) and seasonal troops and spells (at the
   level the Town Hall gets), and shares them by link; a spell
   calculator for Lightning and Earthquake mixes, with hero equipment that strikes a building
   (Fireball, Giant Arrow, Spiky Ball…); a wall calculator for either village; a loot calculator by the attacker's
   Town Hall; a gem calculator for finishing early and buying resources (and gems to finish each
   upgrade underway in the tracker); an equipment ore planner with the weeks of income a goal takes.
5. **Accounts and clans** (clan lookup done: profile, members, Town Hall mix, name search, current
   war with suggested next targets, war log, Clan War League standings and days, raid weekends,
   Clan Capital districts with the troop and spell levels their halls open;
   sign-in with the in-game API token; war, Clan War League and raid history recorded by a Cron
   Trigger once a member signs in; member activity, donations by season, Clan Games points and
   Capital Gold from the same recording; a rush check on player profiles; a home page with your
   war, raids and season, and each saved village's builders, Laboratory, Builder Base and Clock
   Tower; saved villages synced across devices).
6. **Layouts** (done: layouts listed on the village they're made for, grid editor, analyzer with defense coverage heat maps, generator, Builder
   Base with its stages, undo and redo, the game's layout links). A layout drawn here can't be
   sent into the game: the game keeps layouts on its servers and its links only name them.
7. **Assets** (done: every icon is drawn from the game files at build time).
