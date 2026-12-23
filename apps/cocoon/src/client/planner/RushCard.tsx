import { CATEGORIES, type Category, type RushCheck } from "@cocoon/core";
import { Zap } from "lucide-react";
import { useState } from "react";
import { useArt } from "../art";
import { GameIcon } from "../components/GameIcon";
import { formatPercent } from "../format";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Meter } from "../ui/Meter";
import { CATEGORY_LABELS } from "./categories";

const SHOWN = 8;
/** Categories whose missing items are unlocked, not built. */
const UNLOCKED: ReadonlySet<Category> = new Set(["heroes", "guardians", "research", "pets"]);
/** Categories shown for completeness: being behind on them doesn't make a base rushed. */
const UNSCORED: readonly Category[] = ["walls", "equipment"];
const SCORED: readonly Category[] = CATEGORIES.filter((c) => !UNSCORED.includes(c));

/** Plain words for the rush score; thresholds are a judgement call, not a game rule. */
const verdict = (rushed: number) =>
  rushed < 0.005
    ? "Not rushed"
    : rushed < 0.05
      ? "Nearly maxed"
      : rushed < 0.2
        ? "A little rushed"
        : "Rushed";

const DEFAULT_NOTE =
  "Weighted by upgrade time, or by cost for walls and equipment. Upgrades underway count as done.";

/** How far the village is from maxing the Town Hall below its own. */
export function RushCard({ rush, note = DEFAULT_NOTE }: { rush: RushCheck; note?: string }) {
  // With some art loaded, items without any keep their names lined up.
  const art = useArt();
  const [all, setAll] = useState(false);
  const unscored = UNSCORED.filter((c) => rush.categories[c].total > 0);
  // Biggest gaps first; walls last, since they don't count.
  const behind = rush.items.toSorted(
    (a, b) =>
      Number(a.category === "walls") - Number(b.category === "walls") ||
      b.maxLevel - b.lowestLevel - (a.maxLevel - a.lowestLevel) ||
      a.item.name.localeCompare(b.item.name),
  );
  const shown = all ? behind : behind.slice(0, SHOWN);

  return (
    <Card
      title={`Rush check: Town Hall ${rush.townHallLevel}`}
      icon={<Zap />}
      tone="elixir"
      info={note}
    >
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-3xl text-game">{verdict(rush.rushed)}</span>
        <span className="text-muted text-sm">
          {formatPercent(rush.rushed)} short of a maxed Town Hall {rush.townHallLevel}
        </span>
      </div>
      <Meters rush={rush} categories={SCORED} />
      {unscored.length > 0 && (
        <section
          aria-labelledby="rush-unscored"
          className="flex flex-col gap-3 border-line border-t pt-4"
        >
          <h3 id="rush-unscored" className="text-muted text-sm">
            Doesn't count towards the score
          </h3>
          <Meters rush={rush} categories={unscored} />
        </section>
      )}
      {behind.length > 0 && (
        <div className="flex flex-col gap-2 border-line border-t pt-4">
          <h3 className="text-muted text-sm">Below Town Hall {rush.townHallLevel} max</h3>
          <ul className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {shown.map(({ item, category, maxLevel, lowestLevel, copiesBelow }) => (
              <li key={item.key} className="flex justify-between gap-3">
                <span className="flex items-center gap-2">
                  <GameIcon
                    artKey={item.key}
                    level={Math.max(1, lowestLevel)}
                    className="size-5"
                    fallback={art ? <span className="size-5 shrink-0" /> : null}
                  />
                  <span>
                    {item.name}
                    {copiesBelow > 1 && <span className="text-muted"> ×{copiesBelow}</span>}
                  </span>
                </span>
                <span className="text-muted tabular-nums">
                  {lowestLevel > 0
                    ? `from ${lowestLevel}`
                    : UNLOCKED.has(category)
                      ? "not unlocked"
                      : "not built"}{" "}
                  / {maxLevel}
                </span>
              </li>
            ))}
          </ul>
          {behind.length > SHOWN && (
            <Button variant="link" size="sm" className="self-start" onClick={() => setAll(!all)}>
              {all ? "Show fewer" : `Show all ${behind.length}`}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

/** A bar for each category the Town Hall has anything to max in. */
function Meters({ rush, categories }: { rush: RushCheck; categories: readonly Category[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {categories
        .filter((category) => rush.categories[category].total > 0)
        .map((category) => {
          const { done, total } = rush.categories[category];
          return (
            <li key={category}>
              <Meter label={CATEGORY_LABELS[category]} value={done / total} />
            </li>
          );
        })}
    </ul>
  );
}
