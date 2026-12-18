import { BUILDER_CATEGORIES, formatDuration, type Plan, sumTotals } from "@cocoon/core";
import { Castle, FlaskConical, Hammer, PawPrint } from "lucide-react";
import type { ReactNode } from "react";

export function Tile({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-4">
      <span className="flex items-center gap-2 text-muted text-sm [&_svg]:size-4 [&_svg]:shrink-0">
        {icon}
        {label}
      </span>
      <span className="font-semibold text-2xl tabular-nums tracking-tight">{value}</span>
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
        icon={<Castle aria-hidden />}
        value={
          plan.targetTownHall > plan.townHallLevel
            ? `${plan.townHallLevel} → ${plan.targetTownHall}`
            : plan.townHallLevel
        }
        detail={townHallDetail(plan)}
      />
      <Tile
        label="Builders done in"
        icon={<Hammer aria-hidden />}
        value={done(pools.builder.makespanSeconds)}
        detail={`${plan.builders} builders · ${builder.upgrades.toLocaleString()} upgrades`}
      />
      <Tile
        label="Lab done in"
        icon={<FlaskConical aria-hidden />}
        value={done(pools.lab.makespanSeconds)}
        detail={`${plan.categories.research.upgrades.toLocaleString()} research levels`}
      />
      <Tile
        label="Pets done in"
        icon={<PawPrint aria-hidden />}
        value={done(pools.petHouse.makespanSeconds)}
        detail={`${plan.categories.pets.upgrades.toLocaleString()} pet levels`}
      />
    </section>
  );
}
