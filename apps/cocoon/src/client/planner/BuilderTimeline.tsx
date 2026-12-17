import {
  type BuilderSchedule,
  type Category,
  formatDuration,
  type Plan,
  type PlannedTask,
} from "@cocoon/core";
import { type MouseEvent, useId, useRef, useState } from "react";
import { Card } from "../components/Card";
import { CATEGORY_COLORS, CATEGORY_LABELS } from "./categories";

const DAY = 86_400;
/** Tick spacing candidates, in days. */
const TICK_STEPS = [1, 2, 5, 7, 14, 30, 60, 90, 180, 365];
const MAX_TICKS = 6;
const MAX_BUILDERS = 10;

interface Row {
  label: string;
  schedule: BuilderSchedule<PlannedTask>;
}

interface Hover {
  text: string[];
  x: number;
  y: number;
}

const LEGEND: Category[] = ["buildings", "heroes", "traps", "research", "pets"];

/** When a row is first free for planned work: the end of the upgrade already underway, if any. */
const busyUntil = (schedule: BuilderSchedule<PlannedTask>) =>
  schedule.upgrades[0]?.startSeconds ?? schedule.freeAtSeconds;

export function BuilderTimeline({
  plan,
  onBuildersChange,
  buildersOverridden,
}: {
  plan: Plan;
  onBuildersChange: (builders: number | undefined) => void;
  buildersOverridden: boolean;
}) {
  const inputId = useId();
  const chartRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Hover | null>(null);

  const rows: Row[] = [
    ...plan.builders.schedule.builders.map((schedule, i) => ({
      label: `Builder ${i + 1}`,
      schedule,
    })),
    ...(plan.lab.builders[0]?.freeAtSeconds
      ? [{ label: "Laboratory", schedule: plan.lab.builders[0] }]
      : []),
    ...(plan.petHouse.builders[0]?.freeAtSeconds
      ? [{ label: "Pet House", schedule: plan.petHouse.builders[0] }]
      : []),
  ];
  const end = Math.max(0, ...rows.map((r) => r.schedule.freeAtSeconds));
  const endDays = end / DAY;
  const step = TICK_STEPS.find((s) => endDays / s <= MAX_TICKS) ?? 365;
  const ticks = Array.from({ length: Math.floor(endDays / step) + 1 }, (_, i) => i * step);
  const pct = (seconds: number) => (seconds / end) * 100;

  const show = (event: MouseEvent, text: string[]) => {
    const rect = chartRef.current?.getBoundingClientRect();
    if (!rect) return;
    setHover({ text, x: event.clientX - rect.left, y: event.clientY - rect.top });
  };

  return (
    <Card title="Upgrade timeline">
      <div className="flex flex-wrap items-center justify-between gap-3">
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
        </ul>
        <div className="flex items-center gap-2 text-sm">
          <label htmlFor={inputId} className="text-muted">
            Builders
          </label>
          <input
            id={inputId}
            type="number"
            min={1}
            max={MAX_BUILDERS}
            value={plan.builders.count}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isInteger(n) && n >= 1 && n <= MAX_BUILDERS) onBuildersChange(n);
            }}
            className="w-16 rounded-lg border border-line bg-surface-2 px-2 py-1 text-fg"
          />
          {buildersOverridden && (
            <button
              type="button"
              className="text-muted underline hover:text-fg"
              onClick={() => onBuildersChange(undefined)}
            >
              Use my huts
            </button>
          )}
        </div>
      </div>

      {end === 0 ? (
        <p className="text-muted">No timed upgrades left at this Town Hall.</p>
      ) : (
        <div ref={chartRef} className="relative">
          <div className="grid grid-cols-[6.5rem_1fr] gap-y-2">
            {rows.map(({ label, schedule }) => {
              const busy = busyUntil(schedule);
              return (
                <div key={label} className="contents">
                  <span className="self-center text-muted text-sm">{label}</span>
                  <div
                    role="img"
                    aria-label={`${label}: ${schedule.upgrades.length} upgrades, free in ${formatDuration(schedule.freeAtSeconds)}`}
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
                    {busy > 0 && (
                      <Segment
                        onLeave={() => setHover(null)}
                        left={0}
                        width={pct(busy)}
                        color="var(--color-series-muted)"
                        onHover={(e) =>
                          show(e, ["Upgrade already underway", `Done in ${formatDuration(busy)}`])
                        }
                      />
                    )}
                    {schedule.upgrades.map((task) => (
                      <Segment
                        key={task.id}
                        onLeave={() => setHover(null)}
                        left={pct(task.startSeconds)}
                        width={pct(task.durationSeconds)}
                        color={CATEGORY_COLORS[task.category] ?? "var(--color-series-muted)"}
                        onHover={(e) =>
                          show(e, [
                            task.name,
                            `Level ${task.fromLevel} → ${task.toLevel}`,
                            `${formatDuration(task.durationSeconds)}, day ${Math.floor(task.startSeconds / DAY)} to ${Math.ceil(task.endSeconds / DAY)}`,
                          ])
                        }
                      />
                    ))}
                  </div>
                </div>
              );
            })}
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
              className="pointer-events-none absolute z-10 max-w-64 rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs shadow-lg"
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
        Longest upgrades first, each to the builder that frees up soonest. Each copy's levels stay
        on one builder, in order. The upgrade list below has every number.
      </p>
    </Card>
  );
}

function Segment({
  left,
  width,
  color,
  onHover,
  onLeave,
}: {
  left: number;
  width: number;
  color: string;
  onHover: (event: MouseEvent) => void;
  onLeave: () => void;
}) {
  return (
    <span
      aria-hidden
      onMouseMove={onHover}
      onMouseLeave={onLeave}
      className="absolute inset-y-0 rounded-[3px] hover:brightness-125"
      // A 2px gap in the surface colour separates neighbouring upgrades.
      style={{ left: `${left}%`, width: `max(1px, calc(${width}% - 2px))`, background: color }}
    />
  );
}
