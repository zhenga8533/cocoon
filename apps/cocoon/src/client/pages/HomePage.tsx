import {
  copiesOwned,
  formatDuration,
  hallLevelOf,
  townHallLevelOf,
  type WorkerStatus,
  workerStatus,
} from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import { Link, useNavigate } from "@tanstack/react-router";
import { Archive, ChevronRight } from "lucide-react";
import { type ComponentType, lazy, Suspense } from "react";
import { useAccount } from "../account";
import { GameIcon } from "../components/GameIcon";
import { Hero } from "../components/Hero";
import { SampleVillage } from "../components/SampleVillage";
import { VillageImport } from "../components/VillageImport";
import { useGameData } from "../gameData";
import { Agenda } from "../home/Agenda";
import { Today } from "../home/Today";
import { currentVillage } from "../planner/live";
import { Disclosure } from "../ui/Disclosure";
import { Skeleton } from "../ui/Skeleton";
import { useTitle } from "../useTitle";
import { useVillageLabel } from "../villageNames";
import { type SavedVillage, useVillages, villageSlug } from "../villages";

// Loads when opened, with the stores it reads. If it can't, the refresh notice says so (see
// appUpdate.ts) and the rest of the page keeps working.
const BackupPanel = lazy<ComponentType>(() =>
  import("../components/BackupPanel").catch(() => ({ default: () => null })),
);

export function HomePage() {
  useTitle(undefined);
  const gameData = useGameData();
  const villages = Object.values(useVillages((state) => state.villages)).toSorted((a, b) =>
    b.savedAt.localeCompare(a.savedAt),
  );
  const labelOf = useVillageLabel();
  const account = useAccount();
  const navigate = useNavigate();
  const open = (id: string) =>
    navigate({ to: "/villages/$villageSlug", params: { villageSlug: villageSlug(id) } });

  return (
    <>
      {account.data && <Today account={account.data} />}
      {villages.length > 0 ? (
        <section className="flex flex-col gap-1">
          {account.data ? (
            <h2 className="text-2xl text-game">Your villages</h2>
          ) : (
            <h1 className="text-4xl text-game">Your villages</h1>
          )}
          <p className="text-muted">Pick up where you left off, or add another village.</p>
        </section>
      ) : (
        !account.data && <Hero />
      )}

      {villages.length > 1 && gameData.data && (
        <Agenda bundle={gameData.data} villages={villages} />
      )}

      {villages.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
                    <span className="truncate font-medium">{labelOf(saved)}</span>
                    <span className="text-muted text-sm">
                      {townHall > 0 && <>Town Hall {townHall} · </>}
                      saved {new Date(saved.savedAt).toLocaleDateString()}
                    </span>
                    {gameData.data && <Workers bundle={gameData.data} saved={saved} />}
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
        {(villages.length > 0 || account.data) && (
          <h2 className="text-2xl text-game">Add a village</h2>
        )}
        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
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

      <Disclosure
        title="Back up or restore"
        summary="Villages, layouts and goals, in a file"
        icon={<Archive aria-hidden />}
      >
        <Suspense fallback={<Skeleton className="h-24" />}>
          <BackupPanel />
        </Suspense>
      </Disclosure>
    </>
  );
}

/**
 * What a saved village's builders and Laboratory are doing now, and on its Builder Base: its
 * builders, Star Laboratory and when the Clock Tower's free boost is ready.
 */
function Workers({ bundle, saved }: { bundle: GameDataBundle; saved: SavedVillage }) {
  const village = currentVillage(bundle, saved);
  const builderHall = hallLevelOf(bundle, village, "builderBase");
  const clockTower = bundle.items.find((i) => i.key === "clock-tower-bb");
  const hasClockTower = clockTower !== undefined && copiesOwned(village, clockTower) > 0;
  const cooldown = village.boosts?.clocktower_cooldown ?? 0;
  return (
    <>
      <WorkerLine
        status={workerStatus(bundle, village, "home", saved.settings?.builders)}
        lab="lab"
      />
      {builderHall > 0 && (
        <span className="text-sm">
          <span className="text-muted">Builder Hall {builderHall}: </span>
          <WorkerLine
            status={workerStatus(
              bundle,
              village,
              "builderBase",
              saved.settings?.builderBase?.builders,
            )}
            lab="star lab"
          />
          {hasClockTower && (
            <span className="text-muted">
              {" · "}
              {cooldown > 0 ? `Clock Tower in ${formatDuration(cooldown)}` : "Clock Tower ready"}
            </span>
          )}
        </span>
      )}
    </>
  );
}

function WorkerLine({ status, lab }: { status: WorkerStatus; lab: string }) {
  const free = status.builders - status.busy;
  return (
    <span className="text-sm">
      {free > 0 ? (
        <span className="font-medium text-accent">
          {free} of {status.builders} {status.builders === 1 ? "builder" : "builders"} free
        </span>
      ) : (
        <span>
          {status.builders === 1 ? "Builder busy" : "All builders busy"}
          {status.nextBuilderSeconds !== null &&
            ` · next free in ${formatDuration(status.nextBuilderSeconds)}`}
        </span>
      )}
      <span className="text-muted">
        {" · "}
        {status.labSeconds === null ? `${lab} idle` : `${lab} ${formatDuration(status.labSeconds)}`}
      </span>
    </span>
  );
}
