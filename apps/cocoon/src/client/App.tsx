import { useState } from "react";
import { PlayerLookup } from "./components/PlayerLookup";
import { SampleVillage } from "./components/SampleVillage";
import { VillageBar } from "./components/VillageBar";
import { VillageImport } from "./components/VillageImport";
import { useGameData } from "./gameData";
import { Planner } from "./planner/Planner";
import { useCurrentVillage } from "./villages";

export function App() {
  const gameData = useGameData();
  const current = useCurrentVillage();
  const [adding, setAdding] = useState(false);
  const showOnboarding = !current || adding;

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-8 px-4 py-8">
      <header>
        <h1 className="font-semibold text-3xl tracking-tight">
          Cocoon <span className="text-accent">·</span>{" "}
          <span className="font-normal text-muted text-xl">Clash of Clans planner</span>
        </h1>
        <p className="mt-2 text-muted">
          Plan upgrades, schedule your builders and grow your village from rushed to maxed.
        </p>
      </header>

      <main className="flex flex-col gap-6">
        {current && !adding && <VillageBar current={current} onAdd={() => setAdding(true)} />}

        {showOnboarding && (
          <div className="grid items-start gap-6 md:grid-cols-2">
            <VillageImport onDone={() => setAdding(false)} />
            {gameData.data && <SampleVillage bundle={gameData.data} />}
            {adding && (
              <button
                type="button"
                className="text-left text-muted text-sm underline hover:text-fg"
                onClick={() => setAdding(false)}
              >
                Back to {current?.label}
              </button>
            )}
          </div>
        )}

        {gameData.isError && (
          <p className="text-danger">Couldn't load the game data. Reload the page to try again.</p>
        )}
        {current && !adding && gameData.isPending && (
          <p className="text-muted">Loading game data…</p>
        )}
        {current && !adding && gameData.data && <Planner bundle={gameData.data} saved={current} />}

        <PlayerLookup />
      </main>

      <footer className="mt-auto border-line border-t pt-4 text-muted text-xs">
        This material is unofficial and is not endorsed by Supercell. For more information see{" "}
        <a
          className="underline hover:text-fg"
          href="https://supercell.com/en/fan-content-policy/"
          rel="noreferrer"
          target="_blank"
        >
          Supercell's Fan Content Policy
        </a>
        .{gameData.data?.gameVersion && <> Game data from version {gameData.data.gameVersion}.</>}
      </footer>
    </div>
  );
}
