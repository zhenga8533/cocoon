import { CATEGORIES, type Category, formatDuration, type ItemPlan, type Plan } from "@cocoon/core";
import { Link } from "@tanstack/react-router";
import { ListChecks } from "lucide-react";
import { useState } from "react";
import { useArt } from "../art";
import { GameIcon } from "../components/GameIcon";
import { formatAmount, RESOURCE_LABELS, RESOURCE_ORDER, resourcesOr } from "../format";
import { Card } from "../ui/Card";
import { Tabs } from "../ui/Tabs";
import { CATEGORY_LABELS } from "./categories";
import { BUILDER_BASE_PARAM } from "./views";
import { VILLAGE_WORDS } from "./village";

type Copy = ItemPlan["copies"][number];

/** The level a copy reaches with the upgrade underway, which is paid for. */
const levelOf = (c: Copy) => (c.inProgressSeconds && !c.supercharging ? c.level + 1 : c.level);

/** Supercharges a copy keeps: only one at the plan's top level keeps them. */
const chargesOf = (plan: ItemPlan, c: Copy) =>
  levelOf(c) === plan.maxLevel ? (c.supercharge ?? 0) + (c.supercharging ? 1 : 0) : 0;

const span = (values: number[]) => {
  const low = Math.min(...values);
  const high = Math.max(...values);
  return low === high ? `${low}` : `${low}–${high}`;
};

const levelRange = (plan: ItemPlan) => {
  const levels = plan.copies.map(levelOf);
  const atMax = levels.every((l) => l === plan.maxLevel);
  const range = atMax ? `${plan.maxLevel}` : `${span(levels)} → ${plan.maxLevel}`;
  if (!plan.maxSupercharge) return range;
  const charges = plan.copies.map((c) => chargesOf(plan, c));
  return `${range} · supercharge ${span(charges)} → ${plan.maxSupercharge}`;
};

/** The lowest level any copy is at, for its icon. */
const lowestLevel = (plan: ItemPlan) => Math.max(1, Math.min(...plan.copies.map((c) => c.level)));

const timeText = (item: ItemPlan) =>
  item.remaining.durationSeconds ? formatDuration(item.remaining.durationSeconds) : "Instant";

const copiesLeft = (plan: ItemPlan) => {
  const total = plan.copies.reduce((sum, c) => sum + c.count, 0);
  const left = plan.copies
    .filter((c) => levelOf(c) < plan.maxLevel || chargesOf(plan, c) < plan.maxSupercharge)
    .reduce((sum, c) => sum + c.count, 0);
  return total === 1 ? "" : `${left} of ${total}`;
};

/** Why some copies start from nothing: not built yet, or not available until a later hall. */
const note = (plan: ItemPlan, hall: string) => {
  const later = plan.copies.map((c) => c.townHall).filter((t) => t !== undefined);
  if (later.length > 0) return `from ${hall} ${Math.min(...later)}`;
  return plan.copies.some((c) => c.level === 0) ? "not all built" : "";
};

const costText = (plan: ItemPlan) =>
  [
    ...RESOURCE_ORDER.filter((r) => plan.remaining.cost[r]).map(
      (r) => `${formatAmount(plan.remaining.cost[r] ?? 0)} ${RESOURCE_LABELS[r].toLowerCase()}`,
    ),
    ...plan.remaining.either.map(
      (part) => `${formatAmount(part.amount)} ${resourcesOr(part.resources)}`,
    ),
  ].join(", ");

export function UpgradeTable({ plan }: { plan: Plan }) {
  const { hall } = VILLAGE_WORDS[plan.village];
  // With some art loaded, items without any keep their names lined up.
  const art = useArt();
  const available = CATEGORIES.filter((c) => plan.items.some((i) => i.category === c));
  const [category, setCategory] = useState<Category>(available[0] ?? "buildings");
  const inCategory = plan.items.filter((i) => i.category === category);
  const todo = inCategory
    .filter((i) => i.remaining.upgrades > 0)
    .sort(
      (a, b) =>
        b.remaining.durationSeconds - a.remaining.durationSeconds ||
        b.remaining.total - b.remaining.done - (a.remaining.total - a.remaining.done),
    );
  const maxed = inCategory.length - todo.length;
  const showCopies = todo.some((i) => i.copies.reduce((sum, c) => sum + c.count, 0) > 1);

  return (
    <Card title="Upgrades left" icon={<ListChecks />} tone="sky">
      <Tabs
        label="Category"
        value={category}
        onValueChange={setCategory}
        tabs={available.map((c) => ({
          value: c,
          label: (
            <>
              {CATEGORY_LABELS[c]}{" "}
              <span className="tabular-nums">
                {plan.items.filter((i) => i.category === c && i.remaining.upgrades > 0).length}
              </span>
            </>
          ),
        }))}
      >
        {todo.length === 0 ? (
          <p className="text-muted">
            Everything here is maxed for {hall} {plan.targetTownHall}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-muted">
                <tr className="border-line border-b">
                  <th className="py-2 pr-3 sm:pr-4 font-normal">Item</th>
                  {showCopies && (
                    <th className="hidden py-2 pr-4 font-normal sm:table-cell">Copies left</th>
                  )}
                  <th className="py-2 pr-3 sm:pr-4 font-normal">Level</th>
                  <th className="py-2 pr-3 sm:pr-4 font-normal">
                    Cost<span className="sr-only sm:hidden"> and time</span>
                  </th>
                  <th className="hidden py-2 text-right font-normal sm:table-cell">Time</th>
                </tr>
              </thead>
              <tbody>
                {todo.map((item) => (
                  <tr key={item.item.key} className="border-line border-b last:border-0">
                    <td className="py-2 pr-3 sm:pr-4">
                      <span className="flex items-center gap-2">
                        <GameIcon
                          artKey={item.item.key}
                          level={lowestLevel(item)}
                          className="size-7"
                          fallback={art ? <span className="size-7 shrink-0" /> : null}
                        />
                        <span>
                          <ToolLink plan={plan} item={item} />
                          {note(item, hall) && (
                            <span className="ml-2 text-muted text-xs">{note(item, hall)}</span>
                          )}
                          {/* The copies' own column, on a phone. */}
                          {showCopies && copiesLeft(item) && (
                            <span className="block text-muted text-xs tabular-nums sm:hidden">
                              {copiesLeft(item)} left
                            </span>
                          )}
                        </span>
                      </span>
                    </td>
                    {showCopies && (
                      <td className="hidden py-2 pr-4 tabular-nums sm:table-cell">
                        {copiesLeft(item)}
                      </td>
                    )}
                    <td className="whitespace-nowrap py-2 pr-3 tabular-nums sm:pr-4">
                      {levelRange(item)}
                    </td>
                    <td className="py-2 sm:pr-4">
                      {costText(item) || "Free"}
                      {/* The time's own column, on a phone. */}
                      <span className="block text-muted text-xs tabular-nums sm:hidden">
                        {timeText(item)}
                      </span>
                    </td>
                    <td className="hidden whitespace-nowrap py-2 text-right tabular-nums sm:table-cell">
                      {timeText(item)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {maxed > 0 && (
          <p className="text-muted text-xs">
            {maxed} more {maxed === 1 ? "item is" : "items are"} already maxed for {hall}{" "}
            {plan.targetTownHall}.
          </p>
        )}
      </Tabs>
    </Card>
  );
}

/** An item's name, linking to the calculator that goes into its cost: walls' or equipment's. */
function ToolLink({ plan, item }: { plan: Plan; item: ItemPlan }) {
  const view =
    item.category === "walls" ? "walls" : item.category === "equipment" ? "equipment" : null;
  if (!view) return item.item.name;
  const home = plan.village === "home";
  return (
    <Link
      to="/tools"
      search={{
        view,
        // The plan's Town Hall, when it's looking ahead of the village's own.
        ...(home && plan.targetTownHall !== plan.townHallLevel ? { th: plan.targetTownHall } : {}),
        ...(home ? {} : { village: BUILDER_BASE_PARAM }),
      }}
      title={`Open in the ${view === "walls" ? "wall calculator" : "equipment ore planner"}`}
      className="underline decoration-muted/50 underline-offset-2 hover:decoration-current"
    >
      {item.item.name}
    </Link>
  );
}
