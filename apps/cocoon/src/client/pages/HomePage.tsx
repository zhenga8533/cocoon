import { townHallLevelOf } from "@cocoon/core";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { SampleVillage } from "../components/SampleVillage";
import { VillageImport } from "../components/VillageImport";
import { useGameData } from "../gameData";
import { useTitle } from "../useTitle";
import { useVillages, villageSlug } from "../villages";

export function HomePage() {
  useTitle(undefined);
  const gameData = useGameData();
  const villages = Object.values(useVillages((state) => state.villages)).toSorted((a, b) =>
    b.savedAt.localeCompare(a.savedAt),
  );
  const navigate = useNavigate();
  const open = (id: string) =>
    navigate({ to: "/villages/$villageSlug", params: { villageSlug: villageSlug(id) } });

  return (
    <>
      <section className="flex flex-col gap-2">
        <h1 className="font-semibold text-3xl tracking-tight">
          {villages.length > 0 ? "Your villages" : "Plan your village"}
        </h1>
        <p className="text-muted">
          Plan upgrades, schedule your builders and grow your village from rushed to maxed.
        </p>
      </section>

      {villages.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {villages.map((saved) => {
            const townHall = gameData.data ? townHallLevelOf(gameData.data, saved.village) : 0;
            return (
              <li key={saved.id}>
                <Link
                  to="/villages/$villageSlug"
                  params={{ villageSlug: villageSlug(saved.id) }}
                  className="group flex items-center gap-3 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-accent/40 hover:bg-surface-2"
                >
                  <span
                    aria-hidden
                    className="grid size-11 shrink-0 place-items-center rounded-lg bg-surface-3 font-semibold text-lg tabular-nums"
                  >
                    {townHall > 0 ? townHall : "?"}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate font-medium">{saved.label}</span>
                    <span className="text-muted text-sm">
                      {townHall > 0 && <>Town Hall {townHall} · </>}
                      saved {new Date(saved.savedAt).toLocaleDateString()}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden
                    className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <section className="flex flex-col gap-4">
        {villages.length > 0 && <h2 className="font-medium text-lg">Add a village</h2>}
        <div className="grid items-start gap-6 md:grid-cols-2">
          <VillageImport onSaved={open} />
          {gameData.data && <SampleVillage bundle={gameData.data} onSaved={open} />}
        </div>
        {gameData.isError && (
          <p className="text-danger">Couldn't load the game data. Reload the page to try again.</p>
        )}
      </section>
    </>
  );
}
