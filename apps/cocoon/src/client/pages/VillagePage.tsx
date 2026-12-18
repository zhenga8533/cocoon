import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { useEffect } from "react";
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
  const id = villageIdFromSlug(slug);
  const villages = useVillages((state) => state.villages);
  const select = useVillages((state) => state.select);
  const remove = useVillages((state) => state.remove);
  const saved = villages[id];
  const gameData = useGameData();
  const navigate = useNavigate();
  useTitle(saved?.label ?? "Village not found");

  // Remember the last village opened.
  useEffect(() => {
    if (saved) select(saved.id);
  }, [saved, select]);

  if (!saved) {
    return (
      <Card title="Village not found">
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

  const options = Object.values(villages).map((v) => ({ value: v.id, label: v.label }));

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="sr-only">{saved.label}</h1>
        <Select
          aria-label="Village"
          value={saved.id}
          options={options}
          onValueChange={(next) =>
            navigate({ to: "/villages/$villageSlug", params: { villageSlug: villageSlug(next) } })
          }
          className="min-w-56"
        />
        <Link to="/" className={buttonVariants({ variant: "ghost", size: "sm" })}>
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
        <span className="ml-auto text-muted text-xs">
          Saved {new Date(saved.savedAt).toLocaleDateString()}
        </span>
      </div>

      {gameData.isError && (
        <p className="text-danger">Couldn't load the game data. Reload the page to try again.</p>
      )}
      {gameData.isPending && <p className="text-muted">Loading game data…</p>}
      {gameData.data && <Planner bundle={gameData.data} saved={saved} />}
    </>
  );
}
