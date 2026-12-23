import { agendaOf, formatDuration } from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import { Link } from "@tanstack/react-router";
import { CalendarClock } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { GameIcon } from "../components/GameIcon";
import { poolLabel } from "../planner/DoNext";
import { useClock, villageAt } from "../planner/live";
import { BUILDER_BASE_PARAM } from "../planner/views";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { useVillageLabel } from "../villageNames";
import { type SavedVillage, villageSlug } from "../villages";

/** Finishes shown before "Show all". */
const SHOWN = 5;

/** Several villages at a glance: who's free now, and what finishes next in any of them. */
export function Agenda({
  bundle,
  villages,
}: {
  bundle: GameDataBundle;
  villages: readonly SavedVillage[];
}) {
  const clock = useClock();
  const labelOf = useVillageLabel();
  const [all, setAll] = useState(false);
  const { free, finishing } = useMemo(
    () =>
      agendaOf(
        bundle,
        villages.map((saved) => ({
          id: saved.id,
          village: villageAt(bundle, saved, clock),
          builders: {
            home: saved.settings?.builders,
            builderBase: saved.settings?.builderBase?.builders,
          },
        })),
      ),
    [bundle, villages, clock],
  );
  const byId = new Map(villages.map((v) => [v.id, v]));
  const name = (id: string, which: "home" | "builderBase") => {
    const saved = byId.get(id);
    return `${saved ? labelOf(saved) : id}${which === "builderBase" ? " · Builder Base" : ""}`;
  };
  // One line per village with anyone free.
  const groups = new Map<string, typeof free>();
  for (const f of free) {
    const key = `${f.id} ${f.which}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }

  return (
    <Card
      title="All villages"
      icon={<CalendarClock />}
      tone="gold"
      description="Who's free now, and what finishes next."
    >
      <div className="grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2">
        <section aria-label="Free now" className="flex min-w-0 flex-col gap-2">
          <h3 className="font-medium text-sm">Free now</h3>
          {groups.size === 0 ? (
            <p className="text-muted text-sm">Everyone's busy.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {[...groups].map(([key, [first, ...rest]]) => {
                if (!first) return null;
                const workers = [first, ...rest].map((f) =>
                  f.pool === "builder"
                    ? `${f.count} ${f.count === 1 ? "builder" : "builders"}`
                    : poolLabel(f.pool, f.which),
                );
                return (
                  <li key={key}>
                    <VillageRow id={first.id} which={first.which}>
                      <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3">
                        <span className="min-w-0 truncate">{name(first.id, first.which)}</span>
                        <span className="text-accent">{workers.join(", ")}</span>
                      </span>
                    </VillageRow>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-label="Finishing next" className="flex min-w-0 flex-col gap-2">
          <h3 className="font-medium text-sm">Finishing next</h3>
          {finishing.length === 0 ? (
            <p className="text-muted text-sm">Nothing is upgrading.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {finishing.slice(0, all ? undefined : SHOWN).map((f, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: two copies can end together.
                <li key={`${f.id}:${f.item.key}:${f.fromLevel}:${f.secondsLeft}:${i}`}>
                  <VillageRow id={f.id} which={f.which}>
                    <GameIcon
                      artKey={f.item.key}
                      level={Math.max(1, f.fromLevel)}
                      className="size-8"
                      fallback={<span className="size-8 shrink-0" />}
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate">
                        {f.count > 1 && `${f.count} × `}
                        {f.item.name}{" "}
                        <span className="text-muted">
                          {f.supercharge ? `supercharge ${f.supercharge}` : f.fromLevel + 1}
                        </span>
                      </span>
                      <span className="truncate text-muted text-xs">{name(f.id, f.which)}</span>
                    </span>
                    <span className="tabular-nums">{formatDuration(f.secondsLeft)}</span>
                  </VillageRow>
                </li>
              ))}
            </ul>
          )}
          {finishing.length > SHOWN && (
            <Button
              variant="link"
              size="sm"
              className="self-start"
              aria-expanded={all}
              onClick={() => setAll(!all)}
            >
              {all ? "Show fewer" : `Show all ${finishing.length}`}
            </Button>
          )}
        </section>
      </div>
    </Card>
  );
}

/** A line that opens the village's tracker. */
function VillageRow({
  id,
  which,
  children,
}: {
  id: string;
  which: "home" | "builderBase";
  children: ReactNode;
}) {
  return (
    <Link
      to="/villages/$villageSlug"
      params={{ villageSlug: villageSlug(id) }}
      search={{
        view: "track",
        ...(which === "builderBase" ? { village: BUILDER_BASE_PARAM } : {}),
      }}
      className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-surface-2"
    >
      {children}
    </Link>
  );
}
