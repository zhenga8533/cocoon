import type { Plan } from "@cocoon/core";
import { formatDuration, sumTotals } from "@cocoon/core";
import type { Resource } from "@cocoon/game-data";
import { Coins, PartyPopper } from "lucide-react";
import type { ReactNode } from "react";
import { formatAmount, RESOURCE_ORDER } from "../format";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { ResourceChoice } from "./ResourceChoice";
import { VILLAGE_WORDS } from "./village";

/** Daily income per budgeted resource, when the player turned budgeting on. */
type Income = Partial<Record<Resource, number>>;

/** How long the income takes to cover `amount`, in whole days: "12d", or "1y 2mo" for long. */
const daysOf = (amount: number, perDay: number) =>
  formatDuration(Math.ceil(amount / perDay) * 86_400);

export function ResourceTiles({ plan, income = {} }: { plan: Plan; income?: Income }) {
  const { cost: total, either } = sumTotals(plan);
  const resources = RESOURCE_ORDER.filter((r) => (total[r] ?? 0) > 0);

  return (
    <Card title="Still to spend" icon={<Coins />} tone="gold">
      {resources.length === 0 && either.length === 0 ? (
        <p className="flex items-center gap-2 text-muted">
          <PartyPopper aria-hidden className="size-5 text-gold" />
          Nothing left to spend: this village is maxed for its {VILLAGE_WORDS[plan.village].hall}!
        </p>
      ) : (
        <dl className={cn("grid grid-cols-2 gap-3", resources.length > 2 && "sm:grid-cols-3")}>
          {resources.map((resource) => (
            <Tile
              key={resource}
              label={<ResourceChoice resources={[resource]} />}
              amount={total[resource] ?? 0}
              perDay={income[resource] ?? 0}
            />
          ))}
          {either.map((part) => (
            <Tile
              key={part.resources.join()}
              label={<ResourceChoice resources={part.resources} />}
              amount={part.amount}
              // Either one pays, so both incomes count towards it.
              perDay={part.resources.reduce((sum, r) => sum + (income[r] ?? 0), 0)}
              note="on walls, split as you like"
              wide
            />
          ))}
        </dl>
      )}
    </Card>
  );
}

function Tile({
  label,
  amount,
  perDay,
  note,
  wide = false,
}: {
  label: ReactNode;
  amount: number;
  perDay: number;
  note?: string;
  /** A row of its own. */
  wide?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 rounded-xl bg-surface-2 px-3 py-2.5",
        wide && "col-span-full",
      )}
    >
      <dt className="text-muted text-sm">{label}</dt>
      <dd className="text-2xl text-game">{formatAmount(amount)}</dd>
      {note && <dd className="text-muted text-xs">{note}</dd>}
      {perDay > 0 && <dd className="text-muted text-xs">{daysOf(amount, perDay)} of income</dd>}
    </div>
  );
}
