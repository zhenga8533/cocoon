import { townHallLevelOf } from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import { Link } from "@tanstack/react-router";
import { Field } from "../ui/Field";
import { Select } from "../ui/Select";
import { useVillageLabel } from "../villageNames";
import { useVillages, villageSlug } from "../villages";

const NONE = "none";

/** Which saved village the tools fill in from; picking one goes for every tool. */
export function VillagePicker({
  bundle,
  onPick,
}: {
  bundle: GameDataBundle;
  /** After another village is picked. */
  onPick: () => void;
}) {
  const villages = Object.values(useVillages((state) => state.villages));
  const currentId = useVillages((state) => state.currentId);
  const select = useVillages((state) => state.select);
  const labelOf = useVillageLabel();
  if (villages.length === 0) {
    return (
      <p className="text-muted text-sm">
        <Link to="/" hash="add" className="underline underline-offset-2 hover:text-fg">
          Add your village
        </Link>{" "}
        to fill these in with your own levels.
      </p>
    );
  }
  const labels = villages.map(labelOf);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Field label="Fill in from">
        <Select
          value={currentId ?? NONE}
          onValueChange={(id) => {
            select(id === NONE ? null : id);
            onPick();
          }}
          options={[
            ...villages.map((saved, i) => {
              const label = labels[i] ?? saved.id;
              // Two villages can share a name: their tags tell them apart.
              const shared = labels.filter((other) => other === label).length > 1;
              const townHall = townHallLevelOf(bundle, saved.village);
              return {
                value: saved.id,
                label: `${label}${shared ? ` ${saved.id}` : ""}${townHall ? ` · TH ${townHall}` : ""}`,
              };
            }),
            { value: NONE, label: "No village" },
          ]}
        />
      </Field>
      {currentId && (
        <Link
          to="/villages/$villageSlug"
          params={{ villageSlug: villageSlug(currentId) }}
          className="py-0.5 text-muted text-sm underline underline-offset-2 hover:text-fg"
        >
          Open its plan
        </Link>
      )}
    </div>
  );
}
