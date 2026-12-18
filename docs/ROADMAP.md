# Roadmap

1. **Foundations** (done): monorepo, Worker API proxy, player lookup, village export import,
   builder scheduler, CI.
2. **Game data** (pipeline built; bundle from game 18.0.2, needs the current fingerprint):
   CSV extraction pipeline → validated `@cocoon/game-data` bundle. Later: super and seasonal
   troops, supercharges, Town Hall weapons, guardians.
3. **Planner** (v2 done): saved villages; remaining cost, time and progress per category up to
   any Town Hall, with each Town Hall upgrade scheduled ("max first" or "rush"); one builder,
   Laboratory and Pet House schedule sharing a wallet (storage + daily income); Gold Pass time
   boosts and potions; a rush check against the Town Hall below. Next: gate research on the
   Laboratory level (not just the Town Hall), extra builders gained at higher Town Halls, Books
   and Hammers, storage caps, a real village export to test the assumptions against.
4. **Calculators:** army builder, spell and damage calculators, wall and loot calculators.
5. **Accounts and clans:** verify-token sign-in, D1 sync, war/CWL/raid tracking via Cron Triggers,
   push notifications when builders free up.
6. **Layouts:** grid editor → analyzer (defense coverage heatmaps) → generator.
7. **Assets** (icons for research items drawn from the game files; the rest from the Fan Kit):
   next, buildings and traps from `sc/buildings.sc`, then resources, then drop the Fan Kit.
