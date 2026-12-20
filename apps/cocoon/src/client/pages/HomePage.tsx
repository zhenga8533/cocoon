import { townHallLevelOf } from "@cocoon/core";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { GameIcon } from "../components/GameIcon";
import { Hero } from "../components/Hero";
import { SampleVillage } from "../components/SampleVillage";
import { VillageImport } from "../components/VillageImport";
import { useGameData } from "../gameData";
import { Skeleton } from "../ui/Skeleton";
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
      {villages.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h1 className="text-4xl text-game">Your villages</h1>
          <p className="text-muted">Pick up where you left off, or add another village.</p>
        </section>
      ) : (
        <Hero />
      )}

      {villages.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {villages.map((saved) => {
            const townHall = gameData.data ? townHallLevelOf(gameData.data, saved.village) : 0;
            return (
              <li key={saved.id}>
                <Link
                  to="/villages/$villageSlug"
                  params={{ villageSlug: villageSlug(saved.id) }}
                  className="group flex items-center gap-3 rounded-2xl border border-line bg-surface/85 p-4 shadow-card backdrop-blur-sm transition-[translate,border-color] hover:border-accent/50 motion-safe:hover:-translate-y-0.5"
                >
                  <GameIcon
                    artKey="town-hall"
                    level={townHall}
                    className="size-12 transition-transform group-hover:-rotate-3"
                    fallback={
                      <span
                        aria-hidden
                        className="grid size-12 shrink-0 rotate-[-4deg] place-items-center rounded-xl bg-linear-to-b from-gold-hi to-gold font-display text-2xl text-gold-fg shadow-[0_2px_0_var(--color-edge),inset_0_1px_0_rgb(255_255_255/0.5)] transition-transform group-hover:rotate-3"
                      >
                        {townHall > 0 ? townHall : "?"}
                      </span>
                    }
                  />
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

      <section id="add" className="flex scroll-mt-20 flex-col gap-4">
        {villages.length > 0 && <h2 className="text-2xl text-game">Add a village</h2>}
        <div className="grid items-start gap-6 md:grid-cols-2">
          <VillageImport onSaved={open} />
          {gameData.data ? (
            <SampleVillage bundle={gameData.data} onSaved={open} />
          ) : (
            <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface/85 p-5 shadow-card">
              <Skeleton className="h-6 w-44" />
              <Skeleton className="h-4 w-64" />
              <Skeleton className="h-10 w-56" />
            </div>
          )}
        </div>
        {gameData.isError && (
          <p className="text-danger">Couldn't load the game data. Reload the page to try again.</p>
        )}
      </section>
    </>
  );
}
