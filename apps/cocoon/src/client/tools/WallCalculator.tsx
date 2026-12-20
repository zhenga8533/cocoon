import { maxLevelAt, wallCountsOf, wallUpgradeCost } from "@cocoon/core";
import type { GameDataBundle, Resource } from "@cocoon/game-data";
import { BrickWall, Coins, Download } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { GameIcon } from "../components/GameIcon";
import { formatWhole, RESOURCE_LABELS } from "../format";
import { ResourceIcon } from "../planner/ResourceIcon";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { Field } from "../ui/Field";
import { NumberInput } from "../ui/NumberInput";
import { Select } from "../ui/Select";
import { useVillages } from "../villages";
import { TownHallSelect } from "./TownHallSelect";

/** What raising walls to a level costs: enter walls per level, or take them from a village. */
export function WallCalculator({
  bundle,
  townHall,
  maxTownHall,
  onTownHallChange,
}: {
  bundle: GameDataBundle;
  townHall: number;
  maxTownHall: number;
  onTownHallChange: (level: number) => void;
}) {
  const wall = bundle.items.find((i) => i.key === "wall" && i.village === "home");
  const saved = useVillages((state) =>
    state.currentId ? state.villages[state.currentId] : undefined,
  );
  const [counts, setCounts] = useState<Map<number, number>>(() =>
    wall && saved ? wallCountsOf(wall, saved.village) : new Map(),
  );
  const [chosenTarget, setTarget] = useState<number | null>(null);

  const maxLevel = wall ? maxLevelAt(wall, townHall) : 0;
  const target = Math.min(chosenTarget ?? maxLevel, maxLevel);
  const cost = useMemo(
    () => (wall && target > 0 ? wallUpgradeCost(wall, counts, target) : null),
    [wall, counts, target],
  );
  if (!wall) return <p className="text-muted">This game data has no walls.</p>;

  const allowed = wall.countByHall?.[townHall - 1] ?? 0;
  const firstEither = wall.levels.find((level) => level.alternativeCost)?.level;
  const placed = [...counts].reduce((sum, [level, n]) => sum + (level > 0 ? n : 0), 0);
  const highest = Math.max(maxLevel, ...[...counts].filter(([, n]) => n > 0).map(([l]) => l));
  const levels = Array.from({ length: highest }, (_, i) => i + 1);

  const setCount = (level: number, count: number) =>
    setCounts((prev) => new Map(prev).set(level, count));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Card
        title="Your walls"
        icon={<BrickWall />}
        description="How many walls you have at each level."
        actions={
          saved && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCounts(wallCountsOf(wall, saved.village))}
            >
              <Download aria-hidden />
              Load {saved.label}
            </Button>
          )
        }
      >
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <TownHallSelect value={townHall} max={maxTownHall} onValueChange={onTownHallChange} />
          <Field label="Raise to">
            <Select
              value={target}
              onValueChange={setTarget}
              options={Array.from({ length: maxLevel }, (_, i) => ({
                value: maxLevel - i,
                label: `Level ${maxLevel - i}`,
              }))}
            />
          </Field>
        </div>
        <p className={cn("text-sm", placed > allowed ? "text-danger" : "text-muted")}>
          {formatWhole(placed)} of {formatWhole(allowed)} walls placed
          {placed > allowed && `: more than Town Hall ${townHall} allows`}
        </p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {levels.map((level) => (
            <li
              key={level}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/60 py-1.5 pr-1.5 pl-2"
            >
              <GameIcon
                artKey="wall"
                level={level}
                className="size-8"
                fallback={<BrickWall aria-hidden className="size-6 text-muted" />}
              />
              <span className="mr-auto text-sm">
                Level {level}
                {level > maxLevel && <span className="text-muted"> (above TH {townHall})</span>}
              </span>
              <NumberInput
                aria-label={`Walls at level ${level}`}
                value={counts.get(level) ?? 0}
                onValueChange={(n) => setCount(level, n)}
                max={999}
              />
            </li>
          ))}
        </ul>
      </Card>

      <Card
        title={`Cost to level ${target}`}
        icon={<Coins />}
        tone="gold"
        className="lg:sticky lg:top-20"
      >
        {!cost || cost.walls === 0 ? (
          <p className="text-muted text-sm">
            {placed
              ? `Every wall is at level ${target} or above.`
              : "Enter your walls to see the cost."}
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
              <Line label="Walls to raise">{formatWhole(cost.walls)}</Line>
              <Line label="Wall upgrades">{formatWhole(cost.upgrades)}</Line>
              {Object.entries(cost.fixed).map(([resource, amount]) => (
                <Line key={resource} label={<CostLabel resources={[resource as Resource]} />}>
                  {formatWhole(amount)}
                </Line>
              ))}
              {cost.either.map((part) => (
                <Line key={part.resources.join()} label={<CostLabel resources={part.resources} />}>
                  {formatWhole(part.amount)}
                </Line>
              ))}
            </dl>
            <p className="border-line border-t pt-3 text-muted text-xs">
              Each wall upgrade can be paid with a Wall Ring instead.
              {cost.either.length > 0 &&
                firstEither &&
                ` From level ${firstEither}, walls take gold or elixir: split that part however suits your storages.`}
            </p>
          </>
        )}
      </Card>
    </div>
  );
}

function Line({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{children}</dd>
    </>
  );
}

function CostLabel({ resources }: { resources: readonly Resource[] }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {resources.map((resource) => (
        <ResourceIcon key={resource} resource={resource} />
      ))}
      {resources
        .map((resource) => RESOURCE_LABELS[resource].toLowerCase())
        .join(" or ")
        .replace(/^./, (c) => c.toUpperCase())}
    </span>
  );
}
