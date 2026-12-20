import type { TownHallCount } from "@cocoon/core";
import { Castle } from "lucide-react";
import { GameIcon } from "../components/GameIcon";
import { formatPercent } from "../format";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";

/**
 * How many members are at each Town Hall, as bars. Each bar is a toggle that narrows the member
 * list to that Town Hall.
 */
export function TownHallMix({
  mix,
  selected,
  onSelect,
}: {
  mix: TownHallCount[];
  selected: number | null;
  onSelect(townHall: number | null): void;
}) {
  const total = mix.reduce((sum, row) => sum + row.count, 0);
  const most = Math.max(1, ...mix.map((row) => row.count));
  return (
    <Card
      title="Town Halls"
      icon={<Castle />}
      tone="gold"
      description="Pick a Town Hall to see just those members."
      actions={
        selected !== null && (
          <Button variant="ghost" size="sm" onClick={() => onSelect(null)}>
            Show all
          </Button>
        )
      }
    >
      <ul className="flex flex-col gap-1">
        {mix.map(({ townHall, count }) => {
          const on = selected === townHall;
          return (
            <li key={townHall}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onSelect(on ? null : townHall)}
                className={cn(
                  "group flex w-full items-center gap-3 rounded-lg px-2 py-1 text-left text-sm transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-gold",
                  on && "bg-surface-2",
                  selected !== null && !on && "opacity-55",
                )}
              >
                <span className="flex w-20 shrink-0 items-center gap-2">
                  <GameIcon
                    artKey="town-hall"
                    level={townHall}
                    className="size-7"
                    fallback={<span className="size-7 shrink-0" />}
                  />
                  <span className="tabular-nums">
                    <span className="sr-only">Town Hall </span>
                    {townHall}
                  </span>
                </span>
                <span className="relative h-3 flex-1">
                  <span
                    className={cn(
                      "absolute inset-y-0 left-0 rounded-r-[4px] bg-gold/80 transition-[width,background-color] group-hover:bg-gold",
                      on && "bg-gold",
                    )}
                    style={{ width: `${(count / most) * 100}%` }}
                  />
                </span>
                <span className="w-20 shrink-0 text-right tabular-nums">
                  {count}
                  <span className="text-muted"> · {formatPercent(count / total)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
