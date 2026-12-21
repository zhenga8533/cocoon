import { formatDuration, gemsForResource, gemsToFinish } from "@cocoon/core";
import type { GameDataBundle, Resource, Village } from "@cocoon/game-data";
import { ShoppingBag, Timer } from "lucide-react";
import { useState } from "react";
import { formatWhole, RESOURCE_LABELS, RESOURCE_ORDER } from "../format";
import { ResourceIcon } from "../planner/ResourceIcon";
import { Card } from "../ui/Card";
import { NumberInput } from "../ui/NumberInput";
import { RadioGroup } from "../ui/RadioGroup";

const VILLAGES = [
  { value: "home", label: "Home village" },
  { value: "builderBase", label: "Builder Base" },
] as const;

const TIME_FIELDS = [
  { key: "days", label: "Days", seconds: 86_400, max: 999 },
  { key: "hours", label: "Hours", seconds: 3_600, max: 999 },
  { key: "minutes", label: "Minutes", seconds: 60, max: 9_999 },
] as const;
type TimeField = (typeof TIME_FIELDS)[number]["key"];

/** What gems buy: finishing an upgrade early, and resources. */
export function GemCalculator({ bundle }: { bundle: GameDataBundle }) {
  const [village, setVillage] = useState<Village>("home");
  const [time, setTime] = useState<Record<TimeField, number>>({ days: 0, hours: 0, minutes: 0 });
  const [amounts, setAmounts] = useState<Partial<Record<Resource, number>>>({});
  const prices = bundle.gemPrices;
  if (!prices) return <p className="text-muted">This game data has no gem prices.</p>;

  const seconds = TIME_FIELDS.reduce((sum, field) => sum + time[field.key] * field.seconds, 0);
  const timeGems = gemsToFinish(bundle, seconds, village) ?? 0;
  const resources = RESOURCE_ORDER.filter((resource) => prices.resources[resource]);
  const resourceGems = (resource: Resource) =>
    gemsForResource(bundle, resource, amounts[resource] ?? 0) ?? 0;
  const total = resources.reduce((sum, resource) => sum + resourceGems(resource), 0);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
      <Card
        title="Finish early"
        icon={<Timer />}
        tone="sky"
        description="Gems to finish an upgrade, research or anything else on a timer."
      >
        <RadioGroup label="Village" value={village} onValueChange={setVillage} options={VILLAGES} />
        <fieldset className="grid grid-cols-3 gap-3">
          <legend className="mb-2 font-medium text-sm">Time left</legend>
          {TIME_FIELDS.map((field) => (
            <div key={field.key} className="flex flex-col gap-1 text-muted text-sm">
              {field.label}
              <NumberInput
                aria-label={`${field.label} left`}
                value={time[field.key]}
                onValueChange={(value) => setTime({ ...time, [field.key]: value })}
                steppers={false}
                max={field.max}
              />
            </div>
          ))}
        </fieldset>
        <Gems
          label={seconds > 0 ? `To finish ${formatDuration(seconds, 3)}` : "Nothing to finish"}
          gems={timeGems}
        />
        <p className="text-muted text-xs">
          The game's prices:{" "}
          {prices.time[village]
            .map((point) => `${formatDuration(point.at)} ${formatWhole(point.gems)}`)
            .join(" · ")}
          .
        </p>
      </Card>

      <Card
        title="Buy resources"
        icon={<ShoppingBag />}
        tone="gold"
        description="Gems to fill up the rest of an upgrade's cost."
      >
        <ul className="flex flex-col gap-2">
          {resources.map((resource) => (
            <li key={resource} className="flex items-center gap-2 sm:gap-3">
              <ResourceIcon resource={resource} />
              <span className="mr-auto whitespace-nowrap text-sm">{RESOURCE_LABELS[resource]}</span>
              <NumberInput
                aria-label={`${RESOURCE_LABELS[resource]} to buy`}
                value={amounts[resource] ?? 0}
                onValueChange={(amount) => setAmounts({ ...amounts, [resource]: amount })}
                steppers={false}
                max={999_999_999}
                className="w-28 sm:w-36"
              />
              <span className="w-12 text-right text-sm tabular-nums sm:w-20">
                {formatWhole(resourceGems(resource))}
              </span>
            </li>
          ))}
        </ul>
        <Gems label="For all of it" gems={total} />
      </Card>

      <p className="text-muted text-xs lg:col-span-2">
        From the game data: it states a price at a few points (a minute, an hour, a day, a week; 100
        gold, 1,000, 10,000…), and amounts in between are priced along the line between them. An
        estimate: the game may round a gem either way. Resources can only be bought up to what your
        storages hold.
      </p>
    </div>
  );
}

function Gems({ label, gems }: { label: string; gems: number }) {
  return (
    <p className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/60 px-4 py-3">
      <span className="text-muted text-sm">{label}</span>
      <span className="flex items-center gap-2">
        <ResourceIcon resource="gems" className="size-6" />
        <span className="font-display text-2xl tabular-nums">
          {gems > 0 ? `≈ ${formatWhole(gems)}` : "0"}
        </span>
      </span>
    </p>
  );
}
