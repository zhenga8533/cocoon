import type { Plan } from "@cocoon/core";
import { formatDuration, sumTotals } from "@cocoon/core";
import type { Resource } from "@cocoon/game-data";
import { Coins, PartyPopper } from "lucide-react";
import { formatAmount, RESOURCE_LABELS, RESOURCE_ORDER } from "../format";
import { Card } from "../ui/Card";
import { ResourceIcon } from "./ResourceIcon";
import { VILLAGE_WORDS } from "./village";

/** Daily income per budgeted resource, when the player turned budgeting on. */
type Income = Partial<Record<Resource, number>>;

/** How long the income takes to cover `amount`, in whole days: "12d", or "1y 2mo" for long. */
const daysOf = (amount: number, perDay: number) =>
  formatDuration(Math.ceil(amount / perDay) * 86_400);

export function ResourceTiles({ plan, income = {} }: { plan: Plan; income?: Income }) {
  const total = sumTotals(plan).cost;
  const home = plan.village === "home";
  // Walls are priced in the village's gold, though elixir pays for them too.
  const wallResource = home ? "gold" : "builderGold";
  const walls = plan.categories.walls.cost[wallResource] ?? 0;
  const resources = RESOURCE_ORDER.filter((r) => (total[r] ?? 0) > 0);

  return (
    <Card title="Still to spend" icon={<Coins />} tone="gold">
      {resources.length === 0 ? (
        <p className="flex items-center gap-2 text-muted">
          <PartyPopper aria-hidden className="size-5 text-gold" />
          Nothing left to spend: this village is maxed for its {VILLAGE_WORDS[plan.village].hall}!
        </p>
      ) : (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {resources.map((resource) => (
            <div
              key={resource}
              className="flex flex-col gap-0.5 rounded-xl bg-surface-2 px-3 py-2.5"
            >
              <dt className="flex items-center gap-1.5 text-muted text-sm">
                <ResourceIcon resource={resource} />
                {RESOURCE_LABELS[resource]}
              </dt>
              <dd className="text-2xl text-game">{formatAmount(total[resource] ?? 0)}</dd>
              {resource === wallResource && walls > 0 && (
                <dd className="text-muted text-xs">
                  incl. {formatAmount(walls)} on walls{home && " (gold or elixir)"}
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
