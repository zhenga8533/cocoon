import {
  type Coverage,
  defenseOf,
  type Layout,
  layoutVillage,
  type SkipReason,
} from "@cocoon/core";
import type { Upgradable } from "@cocoon/game-data";
import { Radar } from "lucide-react";
import { hallName } from "../layouts";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";

export type CoverageView = "pieces" | "ground" | "air";

/** Steps of the heat map: the fewest defenses each covers, and how strongly it's drawn. */
export const HEAT_STEPS = [
  { from: 1, label: "1–2", opacity: 0.14 },
  { from: 3, label: "3–4", opacity: 0.28 },
  { from: 5, label: "5–6", opacity: 0.42 },
  { from: 7, label: "7–9", opacity: 0.56 },
  { from: 10, label: "10–13", opacity: 0.72 },
  { from: 14, label: "14+", opacity: 0.88 },
] as const;

/** How strongly to draw a tile that `count` defenses reach; 0 for none. */
export function heatOpacity(count: number): number {
  let opacity = 0;
  for (const step of HEAT_STEPS) if (count >= step.from) opacity = step.opacity;
  return opacity;
}

/** The heat map's key: one swatch per step. */
export function HeatLegend({ view }: { view: "ground" | "air" }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted text-xs">
      <span>{view === "ground" ? "Ground" : "Air"} defenses in range:</span>
      <ul className="flex flex-wrap items-center gap-2">
        {HEAT_STEPS.map((step) => (
          <li key={step.from} className="flex items-center gap-1 tabular-nums">
            <svg aria-hidden viewBox="0 0 1 1" className="size-3.5 rounded-sm">
              <rect width="1" height="1" className="fill-surface-2" />
              <rect width="1" height="1" className="fill-heat" opacity={step.opacity} />
            </svg>
            {step.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

const SKIP_TEXT: Record<SkipReason, string> = {
  facesOneWay: "fires one way, and the game data doesn't say how it turns",
  noTargets: "casts spells rather than attacking",
};

const LISTED = 6;

/**
 * What the defenses cover: the least covered buildings, by ground and air, and which defenses the
 * count leaves out.
 */
export function CoverageCard({
  layout,
  coverage,
  items,
  view,
  onSelect,
}: {
  layout: Layout;
  coverage: Coverage;
  items: ReadonlyMap<number, Upgradable>;
  view: CoverageView;
  onSelect: (index: number) => void;
}) {
  const nameOf = (index: number) => {
    const placement = layout.placements[index];
    return (placement && items.get(placement.id)?.name) ?? "Unknown";
  };
  const defenses = layout.placements.filter((placement) => {
    const item = items.get(placement.id);
    const defense = item && defenseOf(item, layout.townHall);
    return defense && !defense.skipped;
  }).length;
  const buildings = coverage.reach.flatMap((reach, index) => (reach ? [{ index, ...reach }] : []));
  const by = view === "air" ? "air" : "ground";
  const other = by === "air" ? "ground" : "air";
  const weakest = [...buildings]
    .sort((a, b) => a[by] - b[by] || a[other] - b[other] || a.index - b.index)
    .slice(0, LISTED);
  const minimum = (kind: "ground" | "air") => Math.min(...buildings.map((b) => b[kind]));
  const uncovered = (kind: "ground" | "air") => buildings.filter((b) => b[kind] === 0).length;

  const skipped = new Map<string, SkipReason>();
  for (const { index, reason } of coverage.skipped) skipped.set(nameOf(index), reason);

  return (
    <Card
      title="Coverage"
      icon={<Radar />}
      description={`How many defenses reach each building, at the highest levels ${hallName(layoutVillage(layout))} ${layout.townHall} allows.`}
    >
      {defenses === 0 || buildings.length === 0 ? (
        <p className="text-muted text-sm">
          Place some defenses and other buildings to see what they cover.
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-1 text-sm">
            {(["ground", "air"] as const).map((kind) => {
              const none = uncovered(kind);
              return (
                <li key={kind} className={cn(none > 0 && "text-danger")}>
                  {none > 0
                    ? `${none === 1 ? "1 building is" : `${none} buildings are`} out of reach of every ${kind} defense.`
                    : `Every building is in reach of at least ${minimum(kind)} ${kind} defense${minimum(kind) === 1 ? "" : "s"}.`}
                </li>
              );
            })}
          </ul>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="mb-1 text-left text-muted text-xs">
                Least covered, by {by} defenses
              </caption>
              <thead className="text-muted text-xs">
                <tr>
                  <th className="py-1 text-left font-normal">Building</th>
                  <th className="py-1 text-right font-normal">Ground</th>
                  <th className="py-1 text-right font-normal">Air</th>
                </tr>
              </thead>
              <tbody>
                {weakest.map((row) => (
                  <tr key={row.index} className="border-line border-t">
                    <td className="py-1">
                      <button
                        type="button"
                        className="text-left hover:text-accent hover:underline"
                        onClick={() => onSelect(row.index)}
                      >
                        {nameOf(row.index)}
                      </button>
                    </td>
                    <td
                      className={cn(
                        "py-1 text-right tabular-nums",
                        row.ground === 0 && "text-danger",
                      )}
                    >
                      {row.ground}
                    </td>
                    <td
                      className={cn("py-1 text-right tabular-nums", row.air === 0 && "text-danger")}
                    >
                      {row.air}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {skipped.size > 0 && (
        <p className="text-muted text-xs">
          Not counted:{" "}
          {[...skipped].map(([name, reason]) => `${name} (${SKIP_TEXT[reason]})`).join("; ")}.
        </p>
      )}
      <p className="text-muted text-xs">
        Ranges are measured from each defense's centre. A building counts a defense that reaches the
        ground around it, where troops stand to attack it.
      </p>
    </Card>
  );
}
