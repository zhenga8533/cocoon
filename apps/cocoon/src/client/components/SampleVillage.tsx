import { createSampleVillage } from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import { useId, useState } from "react";
import { useVillages } from "../villages";
import { buttonClass, Card, inputClass } from "./Card";

const TOWN_HALLS = Array.from({ length: 15 }, (_, i) => i + 4);

export function SampleVillage({ bundle }: { bundle: GameDataBundle }) {
  const selectId = useId();
  const save = useVillages((state) => state.save);
  const [townHall, setTownHall] = useState(14);

  return (
    <Card title="No export handy?">
      <p className="text-muted text-sm">
        Try the planner on a made-up village. It isn't anyone's real account.
      </p>
      <div className="flex gap-2">
        <label className="sr-only" htmlFor={selectId}>
          Town Hall level
        </label>
        <select
          id={selectId}
          className={inputClass}
          value={townHall}
          onChange={(e) => setTownHall(Number(e.target.value))}
        >
          {TOWN_HALLS.map((th) => (
            <option key={th} value={th}>
              Town Hall {th}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={buttonClass}
          onClick={() =>
            save(
              { ...createSampleVillage(bundle, townHall), tag: `#SAMPLE-TH${townHall}` },
              `Sample Town Hall ${townHall}`,
            )
          }
        >
          Try it
        </button>
      </div>
    </Card>
  );
}
