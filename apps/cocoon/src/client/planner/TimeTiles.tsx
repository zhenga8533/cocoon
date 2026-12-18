import { BUILDER_CATEGORIES, formatDuration, type Plan, sumTotals } from "@cocoon/core";
import type { ReactNode } from "react";

export function Tile({
  label,
  value,
  detail,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-4">
      <span className="text-muted text-sm">{label}</span>
      <span className="font-semibold text-2xl">{value}</span>
      {detail && <span className="text-muted text-xs">{detail}</span>}
    </div>
  );
}

const done = (seconds: number) => (seconds > 0 ? formatDuration(seconds) : "Done");

function townHallDetail(plan: Plan) {
  const last = plan.townHalls.at(-1);
  if (!last) return `Planning to max this level`;
  if (last.endSeconds === undefined) return `Town Hall ${last.level} can't be afforded yet`;
  return `Town Hall ${last.level} reached in ${formatDuration(last.endSeconds)}`;
}

export function TimeTiles({ plan }: { plan: Plan }) {
  const builder = sumTotals(plan, BUILDER_CATEGORIES);
  const { pools } = plan.schedule;
  return (
    <section aria-label="Time to max" className="grid grid-cols-2 gap-4 md:grid-cols-4">
      <Tile
        label="Town Hall"
        value={
          plan.targetTownHall > plan.townHallLevel
            ? `${plan.townHallLevel} → ${plan.targetTownHall}`
            : plan.townHallLevel
        }
        detail={townHallDetail(plan)}
      />
      <Tile
        label="Builders finish in"
        value={done(pools.builder.makespanSeconds)}
        detail={`${plan.builders} builders · ${builder.upgrades.toLocaleString()} upgrades`}
      />
      <Tile
        label="Laboratory finishes in"
        value={done(pools.lab.makespanSeconds)}
        detail={`${plan.categories.research.upgrades.toLocaleString()} research levels`}
      />
      <Tile
        label="Pet House finishes in"
        value={done(pools.petHouse.makespanSeconds)}
        detail={`${plan.categories.pets.upgrades.toLocaleString()} pet levels`}
      />
    </section>
  );
}
