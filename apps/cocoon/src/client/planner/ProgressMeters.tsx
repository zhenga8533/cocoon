import { CATEGORIES, type Plan } from "@cocoon/core";
import { TrendingUp } from "lucide-react";
import { Card } from "../ui/Card";
import { Meter } from "../ui/Meter";
import { CATEGORY_LABELS } from "./categories";

/** A meter list: one row per category, its share of the way to max at the target Town Hall. */
export function ProgressMeters({ plan }: { plan: Plan }) {
  const rows = CATEGORIES.filter((c) => plan.categories[c].total > 0);
  return (
    <Card
      title={`Progress to max Town Hall ${plan.targetTownHall}`}
      icon={<TrendingUp />}
      tone="accent"
    >
      <ul className="flex flex-col gap-3">
        {rows.map((category) => {
          const { done, total } = plan.categories[category];
          return (
            <li key={category}>
              <Meter label={CATEGORY_LABELS[category]} value={done / total} />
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
