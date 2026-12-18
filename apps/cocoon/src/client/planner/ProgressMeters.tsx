import { CATEGORIES, type Plan } from "@cocoon/core";
import { Card } from "../components/Card";
import { formatPercent } from "../format";
import { CATEGORY_LABELS } from "./categories";

/** A meter list: one row per category, its share of the way to max at the target Town Hall. */
export function ProgressMeters({ plan }: { plan: Plan }) {
  const rows = CATEGORIES.filter((c) => plan.categories[c].total > 0);
  return (
    <Card title={`Progress to max Town Hall ${plan.targetTownHall}`}>
      <ul className="flex flex-col gap-3">
        {rows.map((category) => {
          const { done, total } = plan.categories[category];
          const ratio = done / total;
          return (
            <li
              key={category}
              className="grid grid-cols-[6rem_1fr_3rem] items-center gap-3 text-sm"
            >
              <span>{CATEGORY_LABELS[category]}</span>
              {/* The percentage beside it is the accessible value; the bar is its picture. */}
              <div aria-hidden className="h-2 rounded-full bg-accent/20">
                <div className="h-2 rounded-full bg-accent" style={{ width: `${ratio * 100}%` }} />
              </div>
              <span className="text-right tabular-nums">{formatPercent(ratio)}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-muted text-xs">
        Weighted by upgrade time; walls and equipment, which upgrade instantly, by cost.
      </p>
    </Card>
  );
}
