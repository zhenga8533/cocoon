import {
  type Category,
  formatDuration,
  type Plan,
  type PlannedTask,
  type ScheduledUpgrade,
  type WorkerSchedule,
} from "@cocoon/core";
import { Hammer } from "lucide-react";
import { type MouseEvent, useMemo, useRef, useState } from "react";
import { Card } from "../ui/Card";
import { CATEGORY_COLORS, CATEGORY_LABELS } from "./categories";

const DAY = 86_400;
/** Tick spacing candidates, in days. */
const TICK_STEPS = [1, 2, 5, 7, 14, 30, 60, 90, 180, 365, 730];
const MAX_TICKS = 6;
const TOWN_HALL = "town-hall";

/** Consecutive levels of one copy on one worker, drawn as one bar. */
interface Run {
  id: string;
  copy: string;
  name: string;
  category: Category;
  fromLevel: number;
  toLevel: number;
  startSeconds: number;
  endSeconds: number;
  workSeconds: number;
  inProgress: boolean;
  townHall: boolean;
}

interface Row {
  label: string;
  runs: Run[];
  freeAtSeconds: number;
}

interface Hover {
  text: string[];
  x: number;
  y: number;
}

const LEGEND: Category[] = ["buildings", "heroes", "traps", "research", "pets"];

function toRuns(upgrades: readonly ScheduledUpgrade<PlannedTask>[]): Run[] {
  const runs: Run[] = [];
  for (const u of upgrades) {
    if (u.endSeconds <= u.startSeconds) continue; // instant: nothing to draw
    const last = runs.at(-1);
    if (
      last &&
      last.copy === u.copy &&
      last.endSeconds === u.startSeconds &&
      !u.inProgress &&
      !last.inProgress
    ) {
      last.toLevel = u.level;
      last.endSeconds = u.endSeconds;
      last.workSeconds += u.durationSeconds;
      continue;
    }
    runs.push({
      id: `${u.copy}@${u.level}`,
      copy: u.copy,
      name: u.name,
      category: u.category,
      fromLevel: u.level - 1,
      toLevel: u.level,
      startSeconds: u.startSeconds,
      endSeconds: u.endSeconds,
      workSeconds: u.durationSeconds,
      inProgress: Boolean(u.inProgress),
      townHall: u.key === TOWN_HALL,
    });
  }
  return runs;
}

const row = (label: string, worker: WorkerSchedule<PlannedTask>): Row => ({
  label,
  runs: toRuns(worker.upgrades),
  freeAtSeconds: worker.freeAtSeconds,
});

const dayText = (seconds: number) => {
  const day = seconds / DAY;
  return day < 1 ? "today" : `day ${Math.floor(day)}`;
};

export function BuilderTimeline({ plan, budgeted }: { plan: Plan; budgeted: boolean }) {
  const chartRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const { pools } = plan.schedule;

  const rows = useMemo(() => {
    const lab = pools.lab.workers[0];
    const petHouse = pools.petHouse.workers[0];
    return [
      ...pools.builder.workers.map((w, i) => row(`Builder ${i + 1}`, w)),
      ...(lab?.upgrades.length ? [row("Laboratory", lab)] : []),
      ...(petHouse?.upgrades.length ? [row("Pet House", petHouse)] : []),
    ];
  }, [pools]);

  const end = Math.max(0, ...rows.map((r) => r.freeAtSeconds));
  const endDays = end / DAY;
  const step = TICK_STEPS.find((s) => endDays / s <= MAX_TICKS) ?? 730;
  const ticks = Array.from({ length: Math.floor(endDays / step) + 1 }, (_, i) => i * step);
  const pct = (seconds: number) => (seconds / end) * 100;
  const milestones = plan.townHalls.filter(
    (t): t is typeof t & { endSeconds: number } => t.endSeconds !== undefined,
  );

  const show = (event: MouseEvent, text: string[]) => {
    const rect = chartRef.current?.getBoundingClientRect();
    if (!rect) return;
    setHover({ text, x: event.clientX - rect.left, y: event.clientY - rect.top });
  };
  const describe = (run: Run) => [
    run.name,
    run.inProgress
      ? `Level ${run.toLevel}, already underway`
      : run.fromLevel + 1 === run.toLevel
        ? `Level ${run.fromLevel} → ${run.toLevel}`
        : `Levels ${run.fromLevel} → ${run.toLevel}`,
    `${dayText(run.startSeconds)} to ${dayText(run.endSeconds)} (${formatDuration(run.endSeconds - run.startSeconds)})`,
    ...(run.workSeconds > run.endSeconds - run.startSeconds + 1
      ? [`${formatDuration(run.workSeconds)} of upgrade time, boosted`]
      : []),
  ];

  return (
    <Card title="Upgrade timeline" icon={<Hammer />} tone="gold">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Legend">
        {LEGEND.map((category) => (
          <li key={category} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="inline-block size-2.5 rounded-sm"
              style={{ background: CATEGORY_COLORS[category] }}
            />
            {CATEGORY_LABELS[category]}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-2.5 rounded-sm bg-series-muted" />
          Underway
        </li>
        {milestones.length > 0 && (
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block h-3 w-0.5 bg-fg" />
            New Town Hall
          </li>
        )}
      </ul>

      {end === 0 ? (
        <p className="text-muted">No timed upgrades left.</p>
      ) : (
        <div ref={chartRef} className="relative">
          <div className="grid grid-cols-[6.5rem_1fr] gap-y-2">
            {milestones.length > 0 && (
              <>
                <span />
                <div aria-hidden className="relative h-4 text-xs">
                  {milestones.map((t) => (
                    <span
                      key={t.level}
                      className="absolute -translate-x-1/2 font-medium whitespace-nowrap"
                      style={{ left: `${pct(t.endSeconds)}%` }}
                    >
                      TH{t.level}
                    </span>
                  ))}
                </div>
              </>
            )}
            {rows.map(({ label, runs, freeAtSeconds }) => (
              <div key={label} className="contents">
                <span className="self-center text-muted text-sm">{label}</span>
                <div
                  role="img"
                  aria-label={`${label}: ${runs.length} upgrades, free in ${formatDuration(freeAtSeconds)}`}
                  className="relative h-6"
                >
                  {ticks.map((day) => (
                    <span
                      key={day}
                      aria-hidden
                      className="absolute inset-y-0 w-px bg-grid"
                      style={{ left: `${pct(day * DAY)}%` }}
                    />
                  ))}
                  {runs.map((run) => (
                    <Segment
                      key={run.id}
                      left={pct(run.startSeconds)}
                      width={pct(run.endSeconds - run.startSeconds)}
                      color={
                        run.inProgress
                          ? "var(--color-series-muted)"
                          : (CATEGORY_COLORS[run.category] ?? "var(--color-series-muted)")
                      }
                      outlined={run.townHall}
                      onHover={(e) => show(e, describe(run))}
                      onLeave={() => setHover(null)}
                    />
                  ))}
                  {milestones.map((t) => (
                    <span
                      key={t.level}
                      aria-hidden
                      className="pointer-events-none absolute -inset-y-1 w-0.5 bg-fg/80"
                      style={{ left: `${pct(t.endSeconds)}%` }}
                    />
                  ))}
                </div>
              </div>
            ))}
            <span />
            <div aria-hidden className="relative h-5 text-muted text-xs tabular-nums">
              {ticks.map((day) => (
                <span
                  key={day}
                  className="absolute -translate-x-1/2"
                  style={{ left: `${pct(day * DAY)}%` }}
                >
                  {day === 0 ? "Now" : `${day}d`}
                </span>
              ))}
            </div>
          </div>
          {hover && (
            <div
              role="tooltip"
              className="pointer-events-none absolute z-10 max-w-72 rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs shadow-lg"
              style={{
                left: hover.x,
                top: hover.y + 16,
                transform:
                  hover.x > (chartRef.current?.clientWidth ?? 0) / 2
                    ? "translateX(-100%)"
                    : undefined,
              }}
            >
              <p className="font-medium text-fg">{hover.text[0]}</p>
              {hover.text.slice(1).map((line) => (
                <p key={line} className="text-muted">
                  {line}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
      <p className="text-muted text-xs">
        Each upgrade starts as soon as a worker is free, the Town Hall it needs is built
        {budgeted ? " and you can afford it" : ""}; the longest chain of levels left goes first.
        {plan.townHalls.length > 0 && (
          <>
            {" "}
            Town Hall upgrades (outlined){" "}
            {plan.strategy === "rush"
              ? "start on the first free builder."
              : "wait until everything the Town Hall before allows is done."}
          </>
        )}{" "}
        The Upgrades tab has every number.
      </p>
    </Card>
  );
}

function Segment({
  left,
  width,
  color,
  outlined,
  onHover,
  onLeave,
}: {
  left: number;
  width: number;
  color: string;
  outlined: boolean;
  onHover: (event: MouseEvent) => void;
  onLeave: () => void;
}) {
  return (
    <span
      aria-hidden
      onMouseMove={onHover}
      onMouseLeave={onLeave}
      className={`absolute inset-y-0 rounded-[3px] hover:brightness-125 ${outlined ? "ring-2 ring-fg ring-inset" : ""}`}
      // A 2px gap in the surface colour separates neighbouring upgrades.
      style={{ left: `${left}%`, width: `max(1px, calc(${width}% - 2px))`, background: color }}
    />
  );
}
