import { createSampleVillage } from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import { Dices } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Field } from "../ui/Field";
import { Select } from "../ui/Select";
import { useVillages } from "../villages";

const TOWN_HALLS = Array.from({ length: 15 }, (_, i) => i + 4).map((th) => ({
  value: th,
  label: `Town Hall ${th}`,
}));

export function SampleVillage({
  bundle,
  onSaved,
}: {
  bundle: GameDataBundle;
  onSaved?: (id: string) => void;
}) {
  const save = useVillages((state) => state.save);
  const [townHall, setTownHall] = useState(14);

  return (
    <Card
      title="No export handy?"
      icon={<Dices />}
      tone="elixir"
      description="Try the planner on a made-up village. It isn't anyone's real account."
    >
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Town Hall level" stacked>
          <Select value={townHall} onValueChange={setTownHall} options={TOWN_HALLS} />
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
