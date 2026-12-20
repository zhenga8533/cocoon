import { townHallLevelOf } from "@cocoon/core";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { Plus, RotateCw, Trash2 } from "lucide-react";
import { useEffect } from "react";
import { EmptyState } from "../components/EmptyState";
import { GameIcon } from "../components/GameIcon";
import { PlayerLink } from "../components/TagLink";
import { useGameData } from "../gameData";
import { Planner } from "../planner/Planner";
import { PlannerSkeleton } from "../planner/PlannerSkeleton";
import { Button, buttonVariants } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Select } from "../ui/Select";
import { useTitle } from "../useTitle";
import { useVillages, villageIdFromSlug, villageSlug } from "../villages";

export function VillagePage() {
  const { villageSlug: slug } = useParams({ from: "/villages/$villageSlug" });
  const { view = "overview" } = useSearch({ from: "/villages/$villageSlug" });
  const id = villageIdFromSlug(slug);
  const villages = useVillages((state) => state.villages);
  const select = useVillages((state) => state.select);
  const remove = useVillages((state) => state.remove);
  const saved = villages[id];
  const gameData = useGameData();
  const navigate = useNavigate({ from: "/villages/$villageSlug" });
  useTitle(saved?.label ?? "Village not found");

  // Remember the last village opened.
  useEffect(() => {
    if (saved) select(saved.id);
  }, [saved, select]);

  if (!saved) {
    return (
      <EmptyState
        title="Village not found"
        actions={
          <>
            <Link to="/" className={buttonVariants()}>
              Your villages
            </Link>
            <Link to="/" hash="add" className={buttonVariants({ variant: "secondary" })}>
              <Plus aria-hidden />
              Add a village
            </Link>
          </>
        }
      >
        There's no village {id} saved in this browser. Villages are kept in the browser they were
        added in, and on every device where you're signed in: import it again here, or sign in to
        bring your villages over.
      </EmptyState>
    );
  }

  const others = Object.values(villages);
  const townHall = gameData.data ? townHallLevelOf(gameData.data, saved.village) : 0;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {townHall > 0 && <GameIcon artKey="town-hall" level={townHall} className="size-16" />}
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="line-clamp-2 break-words text-3xl text-game sm:text-4xl">
              {saved.label}
            </h1>
            <p className="text-muted text-sm">
              {townHall > 0 && <>Town Hall {townHall} · </>}
              <PlayerLink tag={saved.id}>{saved.id}</PlayerLink> · saved{" "}
              {new Date(saved.savedAt).toLocaleDateString()}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {others.length > 1 && (
            <Select
              aria-label="Switch village"
              value={saved.id}
              options={others.map((v) => ({ value: v.id, label: v.label }))}
              onValueChange={(next) =>
                // Keep the section open when switching villages.
                navigate({ params: { villageSlug: villageSlug(next) }, search: (prev) => prev })
              }
              className="min-w-48"
            />
          )}
          <Link to="/" hash="add" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            <Plus aria-hidden />
            Add a village
          </Link>
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="sm" className="hover:text-danger">
                <Trash2 aria-hidden />
                Remove
              </Button>
            }
            title={`Remove ${saved.label}?`}
            description="It's deleted along with its plan settings, here and on your other devices if you're signed in. You can import it again later."
            confirmLabel="Remove"
            onConfirm={() => {
              remove(saved.id);
              navigate({ to: "/" });
            }}
          />
        </div>
      </header>

      {gameData.isError && (
        <p className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-4 text-danger">
          Couldn't load the game data.
          <Button variant="secondary" size="sm" onClick={() => gameData.refetch()}>
            <RotateCw aria-hidden />
            Try again
          </Button>
        </p>
      )}
      {gameData.isPending && <PlannerSkeleton />}
      {gameData.data && (
        <Planner
          bundle={gameData.data}
          saved={saved}
          view={view}
          onViewChange={(next) =>
            navigate({
              search: next === "overview" ? {} : { view: next },
              replace: true,
              // A section switch stays where the tabs are, rather than jumping to the top.
              resetScroll: false,
            })
          }
        />
      )}
    </>
  );
}
