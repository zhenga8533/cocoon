import {
  addOre,
  equipmentByHero,
  equipmentLevelsOf,
  maxLevelAt,
  noOre,
  ORES,
  type OreAmounts,
  oreToLevel,
  oreWeeks,
  type WarResult,
  warOrePerWeek,
} from "@cocoon/core";
import type { GameDataBundle, Upgradable } from "@cocoon/game-data";
import { ArrowRight, Gem, Hammer, Pickaxe, Undo2 } from "lucide-react";
import { type ReactNode, useEffect, useMemo } from "react";
import { GameIcon } from "../components/GameIcon";
import {
  DEFAULT_EQUIPMENT_PLAN,
  type EquipmentPlan,
  NO_VILLAGE,
  useEquipmentPlans,
} from "../equipmentPlan";
import { formatWhole, RESOURCE_LABELS } from "../format";
import { ResourceIcon } from "../planner/ResourceIcon";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { Field } from "../ui/Field";
import { NumberInput } from "../ui/NumberInput";
import { Select } from "../ui/Select";
import type { SavedVillage } from "../villages";
import { TownHallSelect } from "./TownHallSelect";

const RARITY: Record<NonNullable<Upgradable["rarity"]>, string> = {
  common: "Common",
  epic: "Epic",
  legendary: "Legendary",
};

const RESULTS: { value: WarResult; label: string }[] = [
  { value: "win", label: "Won" },
  { value: "draw", label: "Drawn" },
  { value: "lose", label: "Lost" },
];

/**
 * Hero equipment ore: set where each piece is and where you want it, and see the shiny, glowy and
 * starry ore that takes, and how many weeks of clan wars and other income it comes to.
 */
export function EquipmentPlanner({
  bundle,
  townHall,
  maxTownHall,
  onTownHallChange,
  saved,
}: {
  bundle: GameDataBundle;
  townHall: number;
  maxTownHall: number;
  onTownHallChange: (level: number) => void;
  /** The picked village: it has a plan of its own, starting at its levels. */
  saved: SavedVillage | undefined;
}) {
  const planId = saved?.id ?? NO_VILLAGE;
  const stored = useEquipmentPlans((state) => state.plans[planId]) ?? DEFAULT_EQUIPMENT_PLAN;
  const setPlan = useEquipmentPlans((state) => state.set);
  const plan = {
    ...stored,
    set: (changes: Partial<EquipmentPlan>) => setPlan(planId, changes),
  };
  const groups = useMemo(() => equipmentByHero(bundle, townHall), [bundle, townHall]);
  const equipment = useMemo(() => bundle.items.filter((i) => i.kind === "equipment"), [bundle]);

  /** Where a piece is, and the level wanted: never below where it is, nor above the Town Hall's. */
  const levelsOf = (item: Upgradable) => {
    const stored = plan.pieces[item.key];
    const current = Math.min(stored?.current ?? 0, item.levels.length);
    const max = Math.max(current, maxLevelAt(item, townHall));
    const target = Math.min(Math.max(stored?.target ?? current, current), max);
    return { current, target, max };
  };
  const setLevels = (item: Upgradable, current: number, target: number) =>
    plan.set({
      pieces: { ...plan.pieces, [item.key]: { current, target: Math.max(current, target) } },
    });

  const loadVillage = () => {
    if (!saved) return;
    const levels = equipmentLevelsOf(saved.village);
    const pieces = { ...plan.pieces };
    for (const item of equipment) {
      const current = levels.get(item.id) ?? 0;
      pieces[item.key] = { current, target: Math.max(current, pieces[item.key]?.target ?? 0) };
    }
    plan.set({ pieces, loadedFrom: saved.savedAt });
  };
  // Take the village's levels the first time, and again after a newer import; goals stay.
  const stale = saved !== undefined && plan.loadedFrom !== saved.savedAt;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when there's a newer export.
  useEffect(() => {
    if (stale) loadVillage();
  }, [stale]);
  const edited =
    saved !== undefined &&
    !stale &&
    equipment.some(
      (item) =>
        (plan.pieces[item.key]?.current ?? 0) !==
        (equipmentLevelsOf(saved.village).get(item.id) ?? 0),
    );

  const maxOwned = () => {
    const pieces = { ...plan.pieces };
    for (const { equipment: list } of groups) {
      for (const item of list) {
        const { current, max } = levelsOf(item);
        if (current > 0) pieces[item.key] = { current, target: max };
      }
    }
    plan.set({ pieces });
  };
  const clearGoals = () =>
    plan.set({
      pieces: Object.fromEntries(
        Object.entries(plan.pieces).map(([key, { current }]) => [
          key,
          { current, target: current },
        ]),
      ),
    });

  const needs = (item: Upgradable) => {
    const { current, target } = levelsOf(item);
    return oreToLevel(item, current, target);
  };
  const total = groups
    .flatMap((group) => group.equipment)
    .reduce((sum, item) => addOre(sum, needs(item)), noOre());
  const wars = warOrePerWeek(bundle, townHall, plan.warsPerWeek, plan.warResult);
  const income = addOre(wars, plan.other);
  const weeks = oreWeeks(total, income);
  const perWar = warOrePerWeek(bundle, townHall, 1, "win");
  const percent = bundle.warOre?.percent;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <Card
          title="Your equipment"
          icon={<Hammer />}
          description="Where each piece is now, and the level you want it at."
          actions={
            edited && (
              <Button variant="ghost" size="sm" onClick={loadVillage}>
                <Undo2 aria-hidden />
                Back to your village's
              </Button>
            )
          }
        >
          <TownHallSelect value={townHall} max={maxTownHall} onValueChange={onTownHallChange} />
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={maxOwned}>
              Max what you have
            </Button>
            <Button variant="ghost" size="sm" onClick={clearGoals}>
              Clear goals
            </Button>
          </div>
          {groups.length === 0 && (
            <p className="text-muted text-sm">
              Hero equipment comes with the Blacksmith, from a higher Town Hall.
            </p>
          )}
        </Card>

        {groups.map(({ hero, equipment: list }) => {
          const heroTotal = list.reduce((sum, item) => addOre(sum, needs(item)), noOre());
          return (
            <Card
              key={hero.id}
              title={hero.name}
              icon={<GameIcon artKey={hero.key} className="size-6" fallback={<Gem />} />}
              description={
                ORES.some((ore) => heroTotal[ore] > 0) ? (
                  <OreList ore={heroTotal} />
                ) : (
                  "Nothing planned."
                )
              }
            >
              <ul className="flex flex-col gap-2">
                {list.map((item) => {
                  const { current, target, max } = levelsOf(item);
                  const ore = needs(item);
                  return (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface-2/60 p-2"
                    >
                      <GameIcon
                        artKey={item.key}
                        className="size-10"
                        fallback={
                          <span
                            aria-hidden
                            className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-3 font-display text-muted"
                          >
                            {item.name.charAt(0)}
                          </span>
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-sm">{item.name}</p>
                        <p className="text-muted text-xs">
                          {item.rarity ? `${RARITY[item.rarity]} · ` : ""}up to {max} at TH{" "}
                          {townHall}
                        </p>
                      </div>
                      <div className="flex basis-full items-center gap-1.5 sm:basis-auto">
                        <Select
                          className="min-w-0 flex-1 sm:w-32 sm:flex-none"
                          aria-label={`${item.name} now`}
                          value={current}
                          onValueChange={(level) => setLevels(item, level, target)}
                          options={Array.from({ length: item.levels.length + 1 }, (_, i) => ({
                            value: i,
                            label: i === 0 ? "Locked" : `Level ${i}`,
                          }))}
                        />
                        <ArrowRight aria-hidden className="size-4 shrink-0 text-muted" />
                        <Select
                          className="min-w-0 flex-1 sm:w-32 sm:flex-none"
                          aria-label={`${item.name} goal`}
                          value={target}
                          onValueChange={(level) => setLevels(item, current, level)}
                          options={Array.from({ length: max - current + 1 }, (_, i) => ({
                            value: current + i,
                            label: current + i === 0 ? "Locked" : `Level ${current + i}`,
                          }))}
                        />
                      </div>
                      {ORES.some((o) => ore[o] > 0) && (
                        <OreList ore={ore} className="basis-full justify-end" />
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>
          );
        })}
      </div>

      <Card title="Ore needed" icon={<Pickaxe />} tone="gold" className="lg:sticky lg:top-20">
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
          {ORES.map((ore) => (
            <Line key={ore} label={<OreLabel ore={ore} />}>
              {formatWhole(total[ore])}
            </Line>
          ))}
        </dl>

        <section aria-label="Income" className="flex flex-col gap-3 border-line border-t pt-3">
          <h3 className="font-medium text-sm">Ore coming in, a week</h3>
          <Field label="Clan wars" aligned>
            <NumberInput
              aria-label="Clan wars a week"
              value={plan.warsPerWeek}
              onValueChange={(warsPerWeek) => plan.set({ warsPerWeek })}
              max={7}
            />
          </Field>
          <Field label="Usually" aligned>
            <Select
              aria-label="War result"
              value={plan.warResult}
              onValueChange={(warResult) => plan.set({ warResult })}
              options={RESULTS}
            />
          </Field>
          {bundle.warOre && (
            <p className="text-muted text-xs">
              A war won at Town Hall {townHall} pays up to {formatWhole(perWar.shinyOre)} shiny,{" "}
              {formatWhole(perWar.glowyOre)} glowy and {formatWhole(perWar.starryOre)} starry ore
              {percent && `; a draw ${percent.draw}% of that, a loss ${percent.lose}%`}.
            </p>
          )}
          <p className="text-muted text-xs">
            Anything else a week: Star Bonuses, the Trader, events.
          </p>
          {ORES.map((ore) => (
            <Field key={ore} label={<OreLabel ore={ore} />} aligned>
              <NumberInput
                aria-label={`Other ${RESOURCE_LABELS[ore].toLowerCase()} a week`}
                value={plan.other[ore]}
                onValueChange={(amount) => plan.set({ other: { ...plan.other, [ore]: amount } })}
                max={1_000_000}
                steppers={false}
              />
            </Field>
          ))}
        </section>

        <section aria-label="Time" className="flex flex-col gap-2 border-line border-t pt-3">
          <p className="font-medium" data-testid="ore-weeks">
            {weeks.overall === 0
              ? "Set a goal to see how long it takes."
              : weeks.overall === Number.POSITIVE_INFINITY
                ? "Never, at this income."
                : `About ${formatWeeks(weeks.overall)}.`}
          </p>
          {weeks.overall > 0 && (
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
              {ORES.filter((ore) => total[ore] > 0).map((ore) => (
                <Line key={ore} label={<OreLabel ore={ore} />}>
                  {weeks[ore] === Number.POSITIVE_INFINITY ? "never" : formatWeeks(weeks[ore])}
                </Line>
              ))}
            </dl>
          )}
          <p className="text-muted text-xs">
            Income here is {formatWhole(income.shinyOre)} shiny, {formatWhole(income.glowyOre)}{" "}
            glowy and {formatWhole(income.starryOre)} starry ore a week.
          </p>
        </section>
      </Card>
    </div>
  );
}

function formatWeeks(weeks: number) {
  if (weeks === 1) return "1 week";
  if (weeks < 9) return `${weeks} weeks`;
  return `${weeks} weeks (${Math.round(weeks / 4.35)} months)`;
}

function OreLabel({ ore }: { ore: keyof OreAmounts }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <ResourceIcon resource={ore} />
      {RESOURCE_LABELS[ore]}
    </span>
  );
}

function OreList({ ore, className }: { ore: OreAmounts; className?: string }) {
  return (
    <span className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-sm", className)}>
      {ORES.filter((o) => ore[o] > 0).map((o) => (
        <span key={o} className="inline-flex items-center gap-1 tabular-nums">
          <ResourceIcon resource={o} />
          <span className="sr-only">{RESOURCE_LABELS[o]}</span>
          {formatWhole(ore[o])}
        </span>
      ))}
    </span>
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
