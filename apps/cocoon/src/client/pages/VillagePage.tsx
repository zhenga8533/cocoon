import { townHallLevelOf } from "@cocoon/core";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { MapPinOff, Plus, Trash2 } from "lucide-react";
import { useEffect } from "react";
import { GameIcon } from "../components/GameIcon";
import { useGameData } from "../gameData";
import { Planner } from "../planner/Planner";
import { Button, buttonVariants } from "../ui/Button";
import { Card } from "../ui/Card";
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
      <Card title="Village not found" icon={<MapPinOff />} tone="danger">
        <p className="text-muted">
          There's no village {id} saved in this browser. Villages are kept in the browser they were
          added in.
        </p>
        <Link to="/" className={buttonVariants({ variant: "secondary", className: "self-start" })}>
          Back to your villages
        </Link>
      </Card>
    );
  }

  const others = Object.values(villages);
  const townHall = gameData.data ? townHallLevelOf(gameData.data, saved.village) : 0;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {townHall > 0 && (
            <GameIcon artKey="town-hall" level={townHall} px={64} className="size-16" />
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="truncate text-4xl text-game">{saved.label}</h1>
            <p className="text-muted text-sm">
              {townHall > 0 && <>Town Hall {townHall} · </>}
              {saved.id} · saved {new Date(saved.savedAt).toLocaleDateString()}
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
          <Link to="/" className={buttonVariants({ variant: "secondary", size: "sm" })}>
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
            description="It's deleted from this browser, along with its plan settings. You can import it again later."
            confirmLabel="Remove"
            onConfirm={() => {
              remove(saved.id);
              navigate({ to: "/" });
            }}
          />
        </div>
      </header>

      {gameData.isError && (
        <p className="text-danger">Couldn't load the game data. Reload the page to try again.</p>
      )}
      {gameData.isPending && <p className="text-muted">Loading game data…</p>}
      {gameData.data && (
        <Planner
          bundle={gameData.data}
          saved={saved}
          view={view}
          onViewChange={(next) =>
            navigate({ search: next === "overview" ? {} : { view: next }, replace: true })
          }
        />
      )}
    </>
  );
}
