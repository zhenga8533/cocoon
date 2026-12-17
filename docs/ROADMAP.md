# Roadmap

1. **Foundations** (done): monorepo, Worker API proxy, player lookup, village export import,
   builder scheduler, CI.
2. **Game data** (pipeline built; bundle from game 18.0.2, needs the current fingerprint):
   CSV extraction pipeline → validated `@cocoon/game-data` bundle. Later: super and seasonal
   troops, supercharges, Town Hall weapons, guardians.
3. **Planner MVP:** save villages locally; remaining cost and time per hall level; rush score;
   builder and lab schedule views; hero equipment and ore planner.
4. **Calculators:** army builder, spell and damage calculators, wall and loot calculators.
5. **Accounts and clans:** verify-token sign-in, D1 sync, war/CWL/raid tracking via Cron Triggers,
   push notifications when builders free up.
6. **Layouts:** grid editor → analyzer (defense coverage heatmaps) → generator.
7. **Assets:** Fan Kit + extracted icons through the `@cocoon/assets` pipeline.
