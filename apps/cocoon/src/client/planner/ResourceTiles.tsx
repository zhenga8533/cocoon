import type { Plan } from "@cocoon/core";
import { sumTotals } from "@cocoon/core";
import type { Resource } from "@cocoon/game-data";
import { Card } from "../components/Card";
import { formatAmount, RESOURCE_LABELS, RESOURCE_ORDER } from "../format";

/** Daily income per budgeted resource, when the player turned budgeting on. */
type Income = Partial<Record<Resource, number>>;

const daysOf = (amount: number, perDay: number) => {
  const days = Math.ceil(amount / perDay);
  return days === 1 ? "1 day" : `${days.toLocaleString()} days`;
};

export function ResourceTiles({ plan, income = {} }: { plan: Plan; income?: Income }) {
  const total = sumTotals(plan).cost;
  const walls = plan.categories.walls.cost.gold ?? 0;
  const resources = RESOURCE_ORDER.filter((r) => (total[r] ?? 0) > 0);

  return (
    <Card title="Still to spend">
      {resources.length === 0 ? (
        <p className="text-muted">Nothing left: this village is maxed for its Town Hall.</p>
      ) : (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {resources.map((resource) => (
            <div key={resource} className="rounded-lg bg-surface-2 px-3 py-2">
              <dt className="text-muted text-sm">{RESOURCE_LABELS[resource]}</dt>
              <dd className="font-semibold text-xl">{formatAmount(total[resource] ?? 0)}</dd>
              {resource === "gold" && walls > 0 && (
                <dd className="text-muted text-xs">
                  incl. {formatAmount(walls)} on walls (gold or elixir)
                </dd>
              )}
              {(income[resource] ?? 0) > 0 && (
                <dd className="text-muted text-xs">
                  {daysOf(total[resource] ?? 0, income[resource] ?? 0)} of income
                </dd>
              )}
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
