import { CATEGORIES, type Category, type RushCheck } from "@cocoon/core";
import { useState } from "react";
import { Card } from "../components/Card";
import { formatPercent } from "../format";
import { CATEGORY_LABELS } from "./categories";

const SHOWN = 8;
const SCORED: readonly Category[] = CATEGORIES.filter((c) => c !== "walls" && c !== "equipment");

/** Plain words for the rush score; thresholds are a judgement call, not a game rule. */
const verdict = (rushed: number) =>
  rushed < 0.005
    ? "Not rushed"
    : rushed < 0.05
      ? "Nearly maxed"
      : rushed < 0.2
        ? "A little rushed"
        : "Rushed";

/** How far the village is from maxing the Town Hall below its own. */
export function RushCard({ rush }: { rush: RushCheck }) {
  const [all, setAll] = useState(false);
  const rows = SCORED.filter((c) => rush.categories[c].total > 0);
  // Biggest gaps first; walls last, since they don't count.
  const behind = rush.items.toSorted(
    (a, b) =>
      Number(a.category === "walls") - Number(b.category === "walls") ||
      b.maxLevel - b.lowestLevel - (a.maxLevel - a.lowestLevel) ||
      a.item.name.localeCompare(b.item.name),
  );
  const shown = all ? behind : behind.slice(0, SHOWN);

  return (
    <Card title={`Rush check: Town Hall ${rush.townHallLevel}`}>
      <div className="flex items-baseline gap-3">
        <span className="font-semibold text-2xl">{verdict(rush.rushed)}</span>
        <span className="text-muted text-sm">
          {formatPercent(rush.rushed)} short of a maxed Town Hall {rush.townHallLevel}
        </span>
      </div>
      <ul className="flex flex-col gap-3">
        {rows.map((category) => {
          const { done, total } = rush.categories[category];
          const ratio = done / total;
          return (
            <li
              key={category}
              className="grid grid-cols-[6rem_1fr_3rem] items-center gap-3 text-sm"
            >
              <span>{CATEGORY_LABELS[category]}</span>
              <div aria-hidden className="h-2 rounded-full bg-accent/20">
                <div className="h-2 rounded-full bg-accent" style={{ width: `${ratio * 100}%` }} />
              </div>
              <span className="text-right tabular-nums">{formatPercent(ratio)}</span>
            </li>
          );
        })}
      </ul>
      {behind.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-muted text-sm">Below Town Hall {rush.townHallLevel} max</h3>
          <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {shown.map(({ item, maxLevel, lowestLevel, copiesBelow }) => (
              <li key={item.key} className="flex justify-between gap-3">
                <span>
                  {item.name}
                  {copiesBelow > 1 && <span className="text-muted"> ×{copiesBelow}</span>}
                </span>
                <span className="text-muted tabular-nums">
                  {lowestLevel === 0 ? "not built" : `from ${lowestLevel}`} / {maxLevel}
                </span>
              </li>
            ))}
          </ul>
          {behind.length > SHOWN && (
            <button
              type="button"
              className="self-start text-muted text-sm underline hover:text-fg"
              onClick={() => setAll(!all)}
            >
              {all ? "Show fewer" : `Show all ${behind.length}`}
            </button>
          )}
        </div>
      )}
      <p className="text-muted text-xs">
        Weighted by upgrade time; walls and equipment are listed but don't count. Upgrades underway
        count as done.
      </p>
    </Card>
  );
}
