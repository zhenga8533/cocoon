import { CATEGORIES, type Category, formatDuration, type ItemPlan, type Plan } from "@cocoon/core";
import { ListChecks } from "lucide-react";
import { useState } from "react";
import { useArt } from "../art";
import { GameIcon } from "../components/GameIcon";
import { formatAmount, RESOURCE_LABELS, RESOURCE_ORDER } from "../format";
import { Card } from "../ui/Card";
import { Tabs } from "../ui/Tabs";
import { CATEGORY_LABELS } from "./categories";
import { VILLAGE_WORDS } from "./village";

const levelRange = (plan: ItemPlan) => {
  const levels = plan.copies.map((c) => (c.inProgressSeconds ? c.level + 1 : c.level));
  const low = Math.min(...levels);
  const high = Math.max(...levels);
  return `${low === high ? low : `${low}–${high}`} → ${plan.maxLevel}`;
};

/** The lowest level any copy is at, for its icon. */
const lowestLevel = (plan: ItemPlan) => Math.max(1, Math.min(...plan.copies.map((c) => c.level)));

const copiesLeft = (plan: ItemPlan) => {
  const total = plan.copies.reduce((sum, c) => sum + c.count, 0);
  const left = plan.copies
    .filter((c) => (c.inProgressSeconds ? c.level + 1 : c.level) < plan.maxLevel)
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
  RESOURCE_ORDER.filter((r) => plan.remaining.cost[r])
    .map((r) => `${formatAmount(plan.remaining.cost[r] ?? 0)} ${RESOURCE_LABELS[r].toLowerCase()}`)
    .join(", ");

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
              <span className="opacity-70">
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
                  {showCopies && <th className="py-2 pr-3 sm:pr-4 font-normal">Copies left</th>}
                  <th className="py-2 pr-3 sm:pr-4 font-normal">Level</th>
                  <th className="py-2 pr-3 sm:pr-4 font-normal">Cost</th>
                  <th className="py-2 text-right font-normal">Time</th>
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
                          {item.item.name}
                          {note(item, hall) && (
                            <span className="ml-2 text-muted text-xs">{note(item, hall)}</span>
                          )}
                        </span>
                      </span>
                    </td>
                    {showCopies && (
                      <td className="py-2 pr-3 sm:pr-4 tabular-nums">{copiesLeft(item)}</td>
                    )}
                    <td className="py-2 pr-3 sm:pr-4 tabular-nums">{levelRange(item)}</td>
                    <td className="py-2 pr-3 sm:pr-4">{costText(item) || "Free"}</td>
                    <td className="py-2 text-right tabular-nums">
                      {item.remaining.durationSeconds
                        ? formatDuration(item.remaining.durationSeconds)
                        : "Instant"}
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
