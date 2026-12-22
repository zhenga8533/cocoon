import { formatDuration, type NextUp, nextUp, type Plan, type Pool } from "@cocoon/core";
import type { Village } from "@cocoon/game-data";
import { ClipboardCheck, Hammer } from "lucide-react";
import { useMemo } from "react";
import { GameIcon } from "../components/GameIcon";
import { formatAmount, RESOURCE_LABELS } from "../format";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { ResourceIcon } from "./ResourceIcon";
import { VILLAGE_WORDS } from "./village";

/** How many upgrades each kind of worker shows; the tracker has the rest. */
const SHOWN = 3;

/** What a kind of worker is called in a village. */
export const poolLabel = (pool: Pool, village: Village) =>
  pool === "builder" ? "Builders" : pool === "lab" ? VILLAGE_WORDS[village].lab : "Pet House";

type Task = NextUp["now"][number]["task"];

const levels = (task: Task) =>
  task.supercharge
    ? `supercharge ${task.supercharge}`
    : task.level === 1
      ? "build new"
      : `${task.level - 1} → ${task.level}`;

/** What each free worker should start now, by the plan, and what comes when they're all busy. */
export function DoNext({ plan, onTrack }: { plan: Plan; onTrack: () => void }) {
  const pools = useMemo(() => nextUp(plan), [plan]);
  if (pools.length === 0) return null;
  return (
    <Card
      title="Do next"
      icon={<Hammer />}
      actions={
        <Button variant="secondary" size="sm" onClick={onTrack}>
          <ClipboardCheck aria-hidden />
          Mark as started
        </Button>
      }
    >
      <div
        className={cn(
          "grid gap-x-6 gap-y-4",
          pools.length > 1 && "md:grid-cols-2",
          pools.length > 2 && "xl:grid-cols-3",
        )}
      >
        {pools.map((next) => (
          <PoolNext key={next.pool} next={next} village={plan.village} />
        ))}
      </div>
    </Card>
  );
}

function PoolNext({ next, village }: { next: NextUp; village: Village }) {
  const { pool, workers, free, now, later, freeInSeconds } = next;
  const label = poolLabel(pool, village);
  const more = now.slice(SHOWN).reduce((sum, n) => sum + n.count, 0);
  return (
    <section aria-label={label} className="flex min-w-0 flex-col gap-2">
      <h3 className="flex items-baseline justify-between gap-2 font-medium text-sm">
        {label}
        <span className={cn("font-normal text-xs", free > 0 ? "text-accent" : "text-muted")}>
          {pool === "builder" ? `${free} of ${workers} free` : free > 0 ? "free" : "busy"}
        </span>
      </h3>
      {now.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {now.slice(0, SHOWN).map(({ task, count }) => (
            <TaskRow key={task.id} task={task} count={count} />
          ))}
          {more > 0 && <li className="text-muted text-xs">and {more} more</li>}
        </ul>
      ) : later ? (
        <>
          <p className="text-muted text-xs">
            {free > 0
              ? `Nothing to start yet. Next, in ${formatDuration(later.startSeconds)}:`
              : `Next ${pool === "builder" ? "builder " : ""}free in ${formatDuration(freeInSeconds ?? 0)}. Then:`}
          </p>
          <ul>
            <TaskRow task={later} count={1} />
          </ul>
        </>
      ) : (
        <p className="text-muted text-xs">
          {free < workers ? "Nothing left to start after what's underway." : "Nothing to start."}
        </p>
      )}
    </section>
  );
}

function TaskRow({ task, count }: { task: Task; count: number }) {
  return (
    <li className="flex items-center gap-3">
      <GameIcon
        artKey={task.key}
        level={Math.max(1, task.supercharge ? task.level : task.level - 1)}
        className="size-9"
        fallback={<span className="size-9 shrink-0" />}
      />
      <span className="flex min-w-0 flex-col">
        <span className="font-medium text-sm">
          {count > 1 && `${count} × `}
          {task.name} <span className="font-normal text-muted tabular-nums">{levels(task)}</span>
        </span>
        <span className="flex flex-wrap items-center gap-x-3 text-muted text-xs tabular-nums">
          {task.cost?.map((c) => (
            <span key={c.resource} className="inline-flex items-center gap-1">
              <ResourceIcon resource={c.resource} className="size-3.5" />
              {formatAmount(c.amount * count)}
              <span className="sr-only">{RESOURCE_LABELS[c.resource]}</span>
            </span>
          ))}
          <span>
            {task.durationSeconds > 0 ? formatDuration(task.durationSeconds) : "done at once"}
            {count > 1 && task.durationSeconds > 0 && " each"}
          </span>
        </span>
      </span>
    </li>
  );
}
