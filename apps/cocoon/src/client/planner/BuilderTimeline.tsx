import {
  type Category,
  formatDuration,
  type Plan,
  type PlanBoost,
  type PlannedTask,
  type Pool,
  type ScheduledUpgrade,
  type WorkerSchedule,
} from "@cocoon/core";
import type { Resource } from "@cocoon/game-data";
import { Hammer } from "lucide-react";
import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { GameIcon } from "../components/GameIcon";
import { formatAmount, RESOURCE_LABELS, RESOURCE_ORDER } from "../format";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { CATEGORY_COLORS, CATEGORY_LABELS } from "./categories";
import { dateAt, timeTicks } from "./timeAxis";
import { HALL_KEYS, VILLAGE_WORDS } from "./village";

const DAY = 86_400;
const LEGEND: Category[] = ["buildings", "heroes", "traps", "research", "pets", "guardians"];
/** Zoom levels: how much time the visible width shows. */
const ZOOMS = [
  { label: "1 month", days: 30 },
  { label: "3 months", days: 91 },
  { label: "1 year", days: 365 },
  { label: "5 years", days: 1_826 },
] as const;
/** Plans longer than this open zoomed in to a year. */
const FIT_ALL_DAYS = 400;
/** Bars at least this wide (px) show their icon, and this wide their level too. */
const ICON_MIN = 30;
const LEVEL_MIN = 70;
/** How many upgrades "Starting next" lists. */
const NEXT_COUNT = 6;

/** Consecutive levels of one copy on one worker, drawn as one bar. */
interface Run {
  id: string;
  key: string;
  copy: string;
  name: string;
  category: Category;
  worker: string;
  fromLevel: number;
  toLevel: number;
  /** For a run of supercharges: the supercharge before it and the last one it reaches. */
  supercharges?: { from: number; to: number };
  startSeconds: number;
  endSeconds: number;
  workSeconds: number;
  cost: Partial<Record<Resource, number>>;
  inProgress: boolean;
  townHall: boolean;
}

interface Row {
  label: string;
  pool: Pool;
  /** The worker's index in its pool. */
  worker: number;
  runs: Run[];
  freeAtSeconds: number;
}

type Hover = { x: number; y: number } & ({ run: Run } | { boost: PlanBoost });

const POTION_NAMES: Record<Pool, string> = {
  builder: "Builder Potion",
  lab: "Research Potion",
  petHouse: "Pet Potion",
};

const boostName = (boost: PlanBoost) => {
  const name =
    boost.source === "helper"
      ? (boost.name ?? "Helper")
      : boost.source === "clockTower"
        ? "Clock Tower boost"
        : boost.source === "clockTowerPotion"
          ? "Clock Tower Potion"
          : POTION_NAMES[boost.pool];
  return boost.count > 1 ? `${boost.count} × ${name}` : name;
};

/** The boosts that speed up a row's worker: its pool's, and those for it alone. */
const boostsOf = (boosts: readonly PlanBoost[], row: Row) =>
  boosts.filter((b) => b.pool === row.pool && (b.worker === undefined || b.worker === row.worker));

function toRuns(worker: string, upgrades: readonly ScheduledUpgrade<PlannedTask>[]): Run[] {
  const runs: Run[] = [];
  for (const u of upgrades) {
    if (u.endSeconds <= u.startSeconds) continue; // instant: nothing to draw
    const last = runs.at(-1);
    const joins =
      last &&
      last.copy === u.copy &&
      last.endSeconds === u.startSeconds &&
      Boolean(last.supercharges) === Boolean(u.supercharge) &&
      !u.inProgress &&
      !last.inProgress;
    const run: Run = joins
      ? last
      : {
          id: `${u.copy}@${u.level}${u.supercharge ? `s${u.supercharge}` : ""}`,
          key: u.key,
          copy: u.copy,
          name: u.name,
          category: u.category,
          worker,
          fromLevel: u.supercharge ? u.level : u.level - 1,
          toLevel: u.level,
          ...(u.supercharge
            ? { supercharges: { from: u.supercharge - 1, to: u.supercharge } }
            : {}),
          startSeconds: u.startSeconds,
          endSeconds: u.endSeconds,
          workSeconds: 0,
          cost: {},
          inProgress: Boolean(u.inProgress),
          townHall: HALL_KEYS.has(u.key),
        };
    run.toLevel = u.level;
    if (run.supercharges && u.supercharge) run.supercharges.to = u.supercharge;
    run.endSeconds = u.endSeconds;
    run.workSeconds += u.durationSeconds;
    for (const { resource, amount } of u.cost ?? []) {
      run.cost[resource] = (run.cost[resource] ?? 0) + amount;
    }
    if (!joins) runs.push(run);
  }
  return runs;
}

const row = (label: string, worker: WorkerSchedule<PlannedTask>, pool: Pool, index = 0): Row => ({
  label,
  pool,
  worker: index,
  runs: toRuns(label, worker.upgrades),
  freeAtSeconds: worker.freeAtSeconds,
});

const levelText = (run: Run) => {
  const charges = run.supercharges;
  if (charges) {
    return run.inProgress
      ? `Supercharge ${charges.to}, underway`
      : charges.from + 1 === charges.to
        ? `Supercharge ${charges.to}`
        : `Supercharges ${charges.from + 1} → ${charges.to}`;
  }
  return run.inProgress
    ? `Level ${run.toLevel}, underway`
    : run.fromLevel + 1 === run.toLevel
      ? `Level ${run.fromLevel} → ${run.toLevel}`
      : `Levels ${run.fromLevel} → ${run.toLevel}`;
};

/** The level a run reaches, short: a supercharge shows as `S2`. */
const shortLevel = (run: Run) =>
  run.supercharges ? `S${run.supercharges.to}` : String(run.toLevel);

const costText = (cost: Run["cost"]) =>
  RESOURCE_ORDER.filter((r) => cost[r])
    .map((r) => `${formatAmount(cost[r] ?? 0)} ${RESOURCE_LABELS[r].toLowerCase()}`)
    .join(", ");

/** Width of an element, kept up to date as it resizes. */
function useWidth(ref: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/**
 * Every worker's upgrades on a calendar: what is underway, what starts next, and bars for the
 * whole plan, zoomable and scrolling sideways when zoomed in.
 */
export function BuilderTimeline({ plan, budgeted }: { plan: Plan; budgeted: boolean }) {
  const { pools } = plan.schedule;
  const words = VILLAGE_WORDS[plan.village];
  // "Now" is when the plan was made, so the dates stay put while the page is open.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new plan means a new "now".
  const now = useMemo(() => new Date(), [plan]);

  const rows = useMemo(() => {
    const lab = pools.lab.workers[0];
    const petHouse = pools.petHouse.workers[0];
    return [
      ...pools.builder.workers.map((w, i) => row(`Builder ${i + 1}`, w, "builder", i)),
      ...(lab?.upgrades.length ? [row(words.lab, lab, "lab")] : []),
      ...(petHouse?.upgrades.length ? [row("Pet House", petHouse, "petHouse")] : []),
    ];
  }, [pools, words]);
  const runs = useMemo(() => rows.flatMap((r) => r.runs), [rows]);
  const end = Math.max(0, ...rows.map((r) => r.freeAtSeconds));

  const zooms = ZOOMS.filter((z) => z.days * DAY < end);
  const [zoom, setZoom] = useState<number | "all">(() => (end > FIT_ALL_DAYS * DAY ? 365 : "all"));
  const zoomDays = zoom !== "all" && zooms.some((z) => z.days === zoom) ? zoom : "all";

  return (
    <Card
      title="Upgrade timeline"
      info={
        <>
          Each upgrade starts as soon as a worker is free, the {words.hall} it needs is built
          {budgeted ? " and you can afford it" : ""}; the longest chain of levels left goes first.
          {plan.townHalls.length > 0 && (
            <>
              {" "}
              {words.hall} upgrades (outlined){" "}
              {plan.strategy === "rush"
                ? "start on the first free builder."
                : `wait until everything the ${words.hall} before allows is done.`}
            </>
          )}{" "}
          {plan.boosts.length > 0 &&
            "Gold marks under a worker are boosts the plan counts on (potions, helpers, the Clock Tower). "}
          Dates assume every worker starts its next upgrade the moment it's free. The Upgrades tab
          has every number.
        </>
      }
      icon={<Hammer />}
      tone="gold"
      actions={
        zooms.length > 0 && (
          <fieldset className="flex gap-1 rounded-lg bg-surface-2 p-0.5 text-xs">
            <legend className="sr-only">Show</legend>
            {[...zooms, { label: "All", days: "all" as const }].map((z) => (
              <button
                key={z.label}
                type="button"
                aria-pressed={zoomDays === z.days}
                onClick={() => setZoom(z.days)}
                className={cn(
                  "rounded-md px-2.5 py-1 font-medium text-muted hover:text-fg",
                  zoomDays === z.days && "bg-surface text-fg shadow-card",
                )}
              >
                {z.label}
              </button>
            ))}
          </fieldset>
        )
      }
    >
      {end === 0 ? (
        <p className="text-muted">No timed upgrades left.</p>
      ) : (
        <>
          <UpNext runs={runs} now={now} />
          <Legend
            categories={LEGEND.filter((c) => plan.categories[c].upgrades > 0)}
            milestones={plan.townHalls.length > 0 ? words.hall : undefined}
            boosts={plan.boosts.length > 0}
          />
          <Chart
            rows={rows}
            end={end}
            now={now}
            span={zoomDays === "all" ? end : zoomDays * DAY}
            plan={plan}
          />
        </>
      )}
    </Card>
  );
}

function UpNext({ runs, now }: { runs: Run[]; now: Date }) {
  const underway = runs.filter((r) => r.inProgress).toSorted((a, b) => a.endSeconds - b.endSeconds);
  const next = runs
    .filter((r) => !r.inProgress)
    .toSorted((a, b) => a.startSeconds - b.startSeconds || b.workSeconds - a.workSeconds)
    .slice(0, NEXT_COUNT);
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {underway.length > 0 && (
        <RunList title="Underway">
          {underway.map((run) => (
            <RunItem
              key={run.id}
              run={run}
              when={`done ${dateAt(now, run.endSeconds)}`}
              detail={`${formatDuration(run.endSeconds)} left`}
            />
          ))}
        </RunList>
      )}
      <RunList title="Starting next">
        {next.map((run) => (
          <RunItem
            key={run.id}
            run={run}
            when={run.startSeconds < 60 ? "now" : dateAt(now, run.startSeconds)}
            detail={formatDuration(run.workSeconds)}
          />
        ))}
      </RunList>
    </div>
  );
}

function RunList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-1.5">
      <h3 className="font-medium text-muted text-xs uppercase tracking-wide">{title}</h3>
      <ul className="flex flex-col gap-1">{children}</ul>
    </section>
  );
}

function RunItem({ run, when, detail }: { run: Run; when: string; detail: string }) {
  return (
    <li className="flex items-center gap-2.5 rounded-lg bg-surface-2/70 py-1 pr-2.5 pl-1 text-sm">
      <span
        aria-hidden
        className="h-7 w-1 shrink-0 rounded-full"
        style={{ background: CATEGORY_COLORS[run.category] ?? "var(--color-series-muted)" }}
      />
      <GameIcon
        artKey={run.key}
        level={run.toLevel}
        className="size-7"
        fallback={<span className="size-7 shrink-0" />}
      />
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="truncate font-medium">
          {run.name} <span className="text-muted tabular-nums">{shortLevel(run)}</span>
        </span>
        <span className="truncate text-muted text-xs">
          {run.worker} · {detail}
        </span>
      </span>
      <span className="shrink-0 text-right text-xs tabular-nums">{when}</span>
    </li>
  );
}

function Legend({
  categories,
  milestones,
  boosts,
}: {
  categories: Category[];
  /** The hall whose upgrades are outlined, when there are any. */
  milestones: string | undefined;
  /** Whether the plan counts on any boosts. */
  boosts: boolean;
}) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Legend">
      {categories.map((category) => (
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
      {milestones && (
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="inline-block size-2.5 rounded-sm ring-2 ring-fg ring-inset"
          />
          {milestones} upgrade
        </li>
      )}
      {boosts && (
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-1 w-3 rounded-full bg-gold" />
          Boosts
        </li>
      )}
    </ul>
  );
}

function Chart({
  rows,
  end,
  now,
  span,
  plan,
}: {
  rows: Row[];
  end: number;
  now: Date;
  span: number;
  plan: Plan;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLElement>(null);
  const visible = useWidth(scrollRef);
  const [hover, setHover] = useState<Hover | null>(null);

  const scale = Math.max(1, end / span);
  const pxPerSecond = ((visible || 800) * scale) / end;
  const ticks = useMemo(() => timeTicks(now, end, pxPerSecond), [now, end, pxPerSecond]);
  const pct = (seconds: number) => (seconds / end) * 100;
  /** Whether a tick's label has room before the chart ends, at about 7px a character. */
  const fits = (tick: (typeof ticks)[number]) =>
    (end - tick.seconds) * pxPerSecond >= 4 + tick.label.length * 7;
  const milestones = plan.townHalls.filter(
    (t): t is typeof t & { endSeconds: number } => t.endSeconds !== undefined,
  );

  const show = (event: MouseEvent, what: { run: Run } | { boost: PlanBoost }) => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (rect) setHover({ ...what, x: event.clientX - rect.left, y: event.clientY - rect.top });
  };

  const gridLines = (
    <>
      {ticks.map((tick) => (
        <span
          key={tick.seconds}
          aria-hidden
          className={cn("absolute inset-y-0 w-px", tick.major ? "bg-line" : "bg-grid")}
          style={{ left: `${pct(tick.seconds)}%` }}
        />
      ))}
    </>
  );

  return (
    <div ref={frameRef} className="relative flex">
      <div className="flex w-25 shrink-0 flex-col gap-2 pr-1.5 sm:w-28 sm:pr-2">
        {milestones.length > 0 && <span className="h-7" />}
        {rows.map((r) => (
          <span key={r.label} className="flex h-8 flex-col justify-center leading-tight">
            <span className="truncate text-sm">{r.label}</span>
            <span className="truncate text-[11px] text-muted">
              free {dateAt(now, r.freeAtSeconds)}
            </span>
          </span>
        ))}
        <span className="h-5" />
      </div>

      <section
        ref={scrollRef}
        // Focusable when it scrolls, so the keyboard can scroll it too.
        tabIndex={scale > 1 ? 0 : -1}
        aria-label="Timeline chart"
        className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden rounded-md"
      >
        <div className="relative flex flex-col gap-2" style={{ width: `${scale * 100}%` }}>
          {milestones.length > 0 && (
            <div aria-hidden className="relative h-7">
              {milestones.map((t) => (
                <span
                  key={t.level}
                  className="-translate-x-1/2 absolute top-0 flex items-center gap-0.5 whitespace-nowrap rounded-md bg-surface-2 py-0.5 pr-1.5 pl-0.5 font-display text-xs"
                  style={{ left: `${pct(t.endSeconds)}%` }}
                >
                  <GameIcon
                    artKey={VILLAGE_WORDS[plan.village].hallArt}
                    level={t.level}
                    className="size-5"
                  />
                  {VILLAGE_WORDS[plan.village].hallShort}
                  {t.level}
                </span>
              ))}
            </div>
          )}
          {rows.map((r) => {
            const { label, runs, freeAtSeconds } = r;
            const boosts = boostsOf(plan.boosts, r);
            return (
              <div
                key={label}
                role="img"
                aria-label={`${label}: ${runs.length} upgrades${boosts.length ? `, boosted ${boosts.length === 1 ? "once" : `${boosts.length} times`}` : ""}, free ${dateAt(now, freeAtSeconds)}`}
                className="relative h-8"
              >
                {gridLines}
                {runs.map((run) => {
                  const px = (run.endSeconds - run.startSeconds) * pxPerSecond;
                  return (
                    <span
                      key={run.id}
                      aria-hidden
                      onMouseMove={(e) => show(e, { run })}
                      onMouseLeave={() => setHover(null)}
                      className={cn(
                        "absolute inset-y-0 flex items-center gap-1 overflow-hidden rounded-[4px] hover:brightness-110",
                        // Padding would make the shortest upgrades wider than they are.
                        px >= ICON_MIN && "px-0.5",
                        run.townHall && "ring-2 ring-fg ring-inset",
                      )}
                      // A 2px gap in the surface colour separates neighbouring upgrades.
                      style={{
                        left: `${pct(run.startSeconds)}%`,
                        width: `max(1px, calc(${pct(run.endSeconds - run.startSeconds)}% - 2px))`,
                        background: run.inProgress
                          ? "var(--color-series-muted)"
                          : (CATEGORY_COLORS[run.category] ?? "var(--color-series-muted)"),
                      }}
                    >
                      {px >= ICON_MIN && (
                        <GameIcon artKey={run.key} level={run.toLevel} className="size-6" />
                      )}
                      {px >= LEVEL_MIN && (
                        <span className="truncate font-display text-white text-xs [text-shadow:0_1px_1px_rgb(0_0_0/0.6)]">
                          {shortLevel(run)}
                        </span>
                      )}
                    </span>
                  );
                })}
                {milestones.map((t) => (
                  <span
                    key={t.level}
                    aria-hidden
                    className="-inset-y-1 pointer-events-none absolute w-0.5 bg-fg/70"
                    style={{ left: `${pct(t.endSeconds)}%` }}
                  />
                ))}
                {boosts.map((boost) => (
                  // A taller hit area than the mark, in the gap below the row.
                  <span
                    key={`${boost.source}@${boost.startSeconds}`}
                    aria-hidden
                    onMouseMove={(e) => show(e, { boost })}
                    onMouseLeave={() => setHover(null)}
                    className="-bottom-2 absolute flex h-2 items-center"
                    style={{
                      // One at the very end still fits, so the chart has nothing to scroll to.
                      left: `min(${pct(boost.startSeconds)}%, 100% - 4px)`,
                      width: `max(4px, ${pct(Math.min(boost.durationSeconds, end - boost.startSeconds))}%)`,
                    }}
                  >
                    <span className="h-1 w-full rounded-full bg-gold" />
                  </span>
                ))}
              </div>
            );
          })}
          <div aria-hidden className="relative h-5 text-muted text-xs tabular-nums">
            {ticks.filter(fits).map((tick) => (
              <span
                key={tick.seconds}
                className={cn("absolute whitespace-nowrap pl-1", tick.major && "text-fg")}
                style={{ left: `${pct(tick.seconds)}%` }}
              >
                {tick.label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {hover && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 flex max-w-80 gap-2.5 rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs shadow-lg"
          style={{
            left: hover.x,
            top: hover.y + 16,
            transform:
              hover.x > (frameRef.current?.clientWidth ?? 0) / 2 ? "translateX(-100%)" : undefined,
          }}
        >
          {"boost" in hover ? (
            <div className="flex flex-col">
              <p className="font-medium text-fg">{boostName(hover.boost)}</p>
              <p className="text-muted">
                {hover.boost.factor}× as fast for {formatDuration(hover.boost.durationSeconds)}
              </p>
              <p className="text-muted">from {dateAt(now, hover.boost.startSeconds)}</p>
            </div>
          ) : (
            <>
              <GameIcon artKey={hover.run.key} level={hover.run.toLevel} className="size-10" />
              <div className="flex flex-col">
                <p className="font-medium text-fg">{hover.run.name}</p>
                <p className="text-muted">
                  {levelText(hover.run)} · {hover.run.worker}
                </p>
                <p className="text-muted">
                  {dateAt(now, hover.run.startSeconds)} to {dateAt(now, hover.run.endSeconds)} (
                  {formatDuration(hover.run.endSeconds - hover.run.startSeconds)})
                </p>
                {hover.run.workSeconds > hover.run.endSeconds - hover.run.startSeconds + 1 && (
                  <p className="text-muted">
                    {formatDuration(hover.run.workSeconds)} of work, boosted
                  </p>
                )}
                {costText(hover.run.cost) && (
                  <p className="text-muted">{costText(hover.run.cost)}</p>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
