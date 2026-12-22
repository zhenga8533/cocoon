import { hallLevelOf, isWall, maxLevelAt, wallCountsOf, wallUpgradeCost } from "@cocoon/core";
import type { GameDataBundle, Resource, Village } from "@cocoon/game-data";
import { BrickWall, Coins, Download } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { GameIcon } from "../components/GameIcon";
import { formatWhole, resourcesOr } from "../format";
import { maxHallLevel } from "../layouts";
import { ResourceChoice } from "../planner/ResourceChoice";
import { VILLAGE_WORDS } from "../planner/village";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { Field } from "../ui/Field";
import { NumberInput } from "../ui/NumberInput";
import { Select } from "../ui/Select";
import { useVillages } from "../villages";
import { TownHallSelect } from "./TownHallSelect";

const VILLAGES = [
  { value: "home" as const, label: "Home village" },
  { value: "builderBase" as const, label: "Builder Base" },
];

/**
 * What raising walls to a level costs, in either village: enter walls per level, or take them
 * from a saved village.
 */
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
  const saved = useVillages((state) =>
    state.currentId ? state.villages[state.currentId] : undefined,
  );
  const [village, setVillage] = useState<Village>("home");
  const maxBuilderHall = maxHallLevel(bundle, "builderBase");
  const [builderHall, setBuilderHall] = useState(
    () => (saved && hallLevelOf(bundle, saved.village, "builderBase")) || maxBuilderHall,
  );
  const home = village === "home";
  const villagePicker = (
    <Field label="Village">
      <Select value={village} onValueChange={setVillage} options={VILLAGES} />
    </Field>
  );
  return (
    <Walls
      // Each village keeps its own counts while it's open.
      key={village}
      bundle={bundle}
      village={village}
      hall={home ? townHall : builderHall}
      maxHall={home ? maxTownHall : maxBuilderHall}
      onHallChange={home ? onTownHallChange : setBuilderHall}
      villagePicker={villagePicker}
    />
  );
}

function Walls({
  bundle,
  village,
  hall: townHall,
  maxHall,
  onHallChange,
  villagePicker,
}: {
  bundle: GameDataBundle;
  village: Village;
  hall: number;
  maxHall: number;
  onHallChange: (level: number) => void;
  villagePicker: ReactNode;
}) {
  const words = VILLAGE_WORDS[village];
  const wall = bundle.items.find((i) => isWall(i) && i.village === village);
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
  if (!wall) return <p className="text-muted">This game data has no walls here.</p>;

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
          {villagePicker}
          <TownHallSelect
            value={townHall}
            max={maxHall}
            onValueChange={onHallChange}
            label={words.hall}
          />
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
          {placed > allowed && `: more than ${words.hall} ${townHall} allows`}
        </p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {levels.map((level) => (
            <li
              key={level}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/60 py-1.5 pr-1.5 pl-2"
            >
              <GameIcon
                artKey={wall.key}
                level={level}
                className="size-8"
                fallback={<BrickWall aria-hidden className="size-6 text-muted" />}
              />
              <span className="mr-auto text-sm">
                Level {level}
                {level > maxLevel && (
                  <span className="text-muted">
                    {" "}
                    (above {words.hallShort} {townHall})
                  </span>
                )}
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
                <Line key={resource} label={<ResourceChoice resources={[resource as Resource]} />}>
                  {formatWhole(amount)}
                </Line>
              ))}
              {cost.either.map((part) => (
                <Line
                  key={part.resources.join()}
                  label={<ResourceChoice resources={part.resources} />}
                >
                  {formatWhole(part.amount)}
                </Line>
              ))}
            </dl>
            <p className="border-line border-t pt-3 text-muted text-xs">
              Each wall upgrade can be paid with a Wall Ring instead.{" "}
              {cost.either[0] &&
                firstEither &&
                `From level ${firstEither}, walls take ${resourcesOr(cost.either[0].resources)}: split that part however suits your storages.`}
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
