import { createSampleVillage } from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import { Dices } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Field } from "../ui/Field";
import { LazySelect } from "../ui/LazySelect";
import { useVillages } from "../villages";

/** The lowest Town Hall a sample village can be made for. */
const MIN_TOWN_HALL = 4;

/** Town Halls from 4 up to the highest in the game data, so game updates add new ones. */
function townHallOptions(bundle: GameDataBundle) {
  const top = bundle.items.find((item) => item.key === "town-hall")?.levels.length ?? MIN_TOWN_HALL;
  return Array.from({ length: Math.max(1, top - MIN_TOWN_HALL + 1) }, (_, i) => {
    const th = MIN_TOWN_HALL + i;
    return { value: th, label: `Town Hall ${th}` };
  });
}

export function SampleVillage({
  bundle,
  onSaved,
}: {
  bundle: GameDataBundle;
  onSaved?: (id: string) => void;
}) {
  const save = useVillages((state) => state.save);
  const [townHall, setTownHall] = useState(14);
  const options = useMemo(() => townHallOptions(bundle), [bundle]);

  return (
    <Card
      title="No export handy?"
      icon={<Dices />}
      tone="elixir"
      description="Try the planner on a made-up village. It isn't anyone's real account."
    >
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Town Hall level" stacked>
          <LazySelect value={townHall} onValueChange={setTownHall} options={options} />
        </Field>
        <Button
          onClick={() => {
            const id = save(
              { ...createSampleVillage(bundle, townHall), tag: `#SAMPLE-TH${townHall}` },
              `Sample Town Hall ${townHall}`,
            );
            onSaved?.(id);
          }}
        >
          Try it
        </Button>
      </div>
    </Card>
  );
}
