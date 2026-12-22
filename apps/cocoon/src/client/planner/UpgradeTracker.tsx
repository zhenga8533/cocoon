import {
  type AvailableUpgrade,
  availableUpgrades,
  CATEGORIES,
  type Category,
  finishUpgrade,
  formatDuration,
  gemsToFinish,
  isHall,
  type Plan,
  type Pool,
  startUpgrade,
  TrackerError,
  upgradesUnderway,
  type VillageExport,
} from "@cocoon/core";
import type { GameDataBundle, UpgradeLevel } from "@cocoon/game-data";
import { Check, Hammer, ListChecks, Play, Search, Undo2 } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { GameIcon } from "../components/GameIcon";
import { formatAmount, formatWhole } from "../format";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Input } from "../ui/Input";
import { NumberInput } from "../ui/NumberInput";
import { Tabs } from "../ui/Tabs";
import { type SavedVillage, useVillages } from "../villages";
import { CATEGORY_LABELS } from "./categories";
import { poolLabel } from "./DoNext";
import { currentVillage, type LiveVillage } from "./live";
import { ResourceIcon } from "./ResourceIcon";
import { VILLAGE_WORDS } from "./village";

/** How many upgrades "Start next" suggests. */
const NEXT_COUNT = 6;

interface Props {
  bundle: GameDataBundle;
  plan: Plan;
  saved: SavedVillage;
  live: LiveVillage;
  /** Gold Pass boosts, which shorten upgrades started now. */
  timeReduction: Partial<Record<Pool, number>>;
}

/**
 * Keeps a saved village in step with the game between exports: what's upgrading and when it ends,
 * what to start next, and every upgrade that could start now. Starting or finishing one changes
 * the saved village, and the plan follows.
 */
export function UpgradeTracker({ bundle, plan, saved, live, timeReduction }: Props) {
  const updateVillage = useVillages((state) => state.updateVillage);
  const undo = useVillages((state) => state.undo);
  const canUndo = useVillages((state) => (state.history[saved.id]?.length ?? 0) > 0);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);

  const which = plan.village;
  const words = VILLAGE_WORDS[which];
  const underway = useMemo(
    () => upgradesUnderway(bundle, live.village, which),
    [bundle, live.village, which],
  );
  const available = useMemo(
    () => availableUpgrades(bundle, live.village, which),
    [bundle, live.village, which],
  );
  const next = useMemo(() => suggestions(plan, available), [plan, available]);

  // What a new hall unlocks, such as troops and heroes, only shows in the next export.
  const hallUp =
    underway.some((u) => isHall(u.item)) ||
    live.finished.some((f) => bundle.items.some((i) => i.key === f.key && isHall(i)));

  const busy = (pool: Pool) =>
    underway.filter((u) => u.pool === pool).reduce((sum, u) => sum + u.count, 0);
  const workers: Record<Pool, number> = { builder: plan.builders, lab: 1, petHouse: 1 };
  const free = (pool: Pool) => workers[pool] - busy(pool);
  const hasPetHouse = plan.items.some((i) => i.category === "pets");

  function change(text: string, apply: (village: VillageExport) => VillageExport) {
    try {
      updateVillage(saved.id, apply(currentVillage(bundle, saved)));
      setNote({ text });
    } catch (err) {
      if (!(err instanceof TrackerError)) throw err;
      setNote({ text: err.message, error: true });
    }
  }
  const start = (u: AvailableUpgrade, count = 1) => {
    const instant = seconds(u.next, u.pool, timeReduction) === 0;
    change(
      u.supercharge
        ? `${instant ? "Did" : "Started"} supercharge ${u.supercharge} on ${count > 1 ? `${count} × ` : ""}${u.item.name}.`
        : `${instant ? "Upgraded" : "Started"} ${count > 1 ? `${count} × ` : ""}${u.item.name} to level ${u.next.level}.`,
      (village) =>
        startUpgrade(bundle, village, {
          key: u.item.key,
          fromLevel: u.fromLevel,
          count,
          timeReduction,
          ...(u.supercharge ? { supercharge: u.supercharge } : {}),
        }),
    );
  };

  return (
    <>
      {note && (
        <p
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm shadow-card"
        >
          <span className={note.error ? "text-danger" : undefined}>{note.text}</span>
          {canUndo && !note.error && (
            <Button
              variant="link"
              size="sm"
              onClick={() => {
                undo(saved.id);
                setNote({ text: "Undone." });
              }}
            >
              <Undo2 aria-hidden className="size-3.5" />
              Undo
            </Button>
          )}
        </p>
      )}

      <Card
        title="Underway"
        icon={<Hammer />}
        description={`Upgrades running now. Finished one early with ${which === "home" ? "gems, a Book or a Hammer" : "gems"}? Mark it done.`}
      >
        <ul className="flex flex-wrap gap-2 text-sm">
          {(["builder", "lab", ...(hasPetHouse ? ["petHouse" as const] : [])] as Pool[]).map(
            (pool) => (
              <li
                key={pool}
                className="rounded-full border border-line bg-surface-2/70 px-3 py-1 tabular-nums"
              >
                {poolLabel(pool, which)}{" "}
                <span className={free(pool) > 0 ? "text-accent" : "text-muted"}>
                  {pool === "builder"
                    ? `${Math.max(0, free(pool))} of ${workers.builder} free`
                    : free(pool) > 0
                      ? "free"
                      : "busy"}
                </span>
              </li>
            ),
          )}
        </ul>
        {hallUp && (
          <p className="text-muted text-sm">
            A new {words.hall} unlocks things this village doesn't list yet. Once it's done, import
            the village from the game again so the plan includes them.
          </p>
        )}
        {underway.length === 0 ? (
          <p className="text-muted text-sm">Nothing is upgrading. Start something below.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {underway.map((u) => (
              <Row
                key={`${u.item.key}:${u.fromLevel}:${u.supercharge ?? 0}:${u.secondsLeft}`}
                artKey={u.item.key}
                level={u.supercharge ? u.fromLevel : u.fromLevel + 1}
                name={u.item.name}
                levels={
                  u.supercharge
                    ? `${u.fromLevel} · supercharge ${u.supercharge}`
                    : `${u.fromLevel} → ${u.fromLevel + 1}`
                }
                detail={`${formatDuration(u.secondsLeft)} left · ends ${endsAt(live.now + u.secondsLeft)}${gemsText(gemsToFinish(bundle, u.secondsLeft, u.item.village))}`}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      change(
                        u.supercharge
                          ? `Finished ${u.item.name} supercharge ${u.supercharge}.`
                          : `Finished ${u.item.name} level ${u.fromLevel + 1}.`,
                        (village) =>
                          finishUpgrade(bundle, village, {
                            key: u.item.key,
                            fromLevel: u.fromLevel,
                            ...(u.supercharge ? { supercharge: u.supercharge } : {}),
                          }),
                      )
                    }
                  >
                    <Check aria-hidden className="size-4" />
                    Done
                  </Button>
                }
              />
            ))}
          </ul>
        )}
      </Card>

      <Card
        title="Start next"
        icon={<Play />}
        tone="gold"
        description="What the plan starts first. Started one in the game? Mark it here."
      >
        {next.length === 0 ? (
          <p className="text-muted text-sm">
            Nothing to start: everything the {words.hall} allows is maxed or underway.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {next.map(({ upgrade: u, startSeconds }) => (
              <Row
                key={stepOf(u)}
                artKey={u.item.key}
                level={Math.max(1, u.fromLevel)}
                name={u.item.name}
                levels={levelsText(u)}
                detail={
                  <>
                    <Cost level={u.next} />
                    <span>{timeText(u, timeReduction)}</span>
                    <span className="text-muted">
                      {startSeconds <= 60
                        ? "plan: now"
                        : `plan: in ${formatDuration(startSeconds)}`}
                    </span>
                  </>
                }
                action={
                  <StartButton
                    upgrade={u}
                    noWorker={free(u.pool) <= 0 && seconds(u.next, u.pool, timeReduction) > 0}
                    onStart={start}
                  />
                }
              />
            ))}
          </ul>
        )}
      </Card>

      <AllUpgrades
        available={available}
        timeReduction={timeReduction}
        free={free}
        onStart={start}
      />
    </>
  );
}

/** Every upgrade that could start now, by category, with a name filter. */
function AllUpgrades({
  available,
  timeReduction,
  free,
  onStart,
}: {
  available: AvailableUpgrade[];
  timeReduction: Partial<Record<Pool, number>>;
  free: (pool: Pool) => number;
  onStart: (u: AvailableUpgrade, count?: number) => void;
}) {
  const categories = CATEGORIES.filter((c) => available.some((u) => u.category === c));
  const [chosen, setChosen] = useState<Category | null>(null);
  const category = chosen && categories.includes(chosen) ? chosen : (categories[0] ?? "buildings");
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase();
  const rows = available.filter((u) =>
    needle ? u.item.name.toLocaleLowerCase().includes(needle) : u.category === category,
  );

  return (
    <Card
      title="All upgrades"
      icon={<ListChecks />}
      tone="sky"
      description="Everything that could start now, for upgrades the plan doesn't start first."
    >
      <label className="relative block">
        <Search
          aria-hidden
          className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-3 size-4 text-muted"
        />
        <Input
          aria-label="Find an upgrade"
          placeholder="Find an upgrade"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-9"
        />
      </label>
      {needle ? (
        <UpgradeList rows={rows} timeReduction={timeReduction} free={free} onStart={onStart} />
      ) : categories.length === 0 ? (
        <p className="text-muted text-sm">Nothing can start right now.</p>
      ) : (
        <Tabs
          label="Category"
          value={category}
          onValueChange={setChosen}
          tabs={categories.map((c) => ({
            value: c,
            label: (
              <>
                {CATEGORY_LABELS[c]}{" "}
                <span className="tabular-nums">
                  {available.filter((u) => u.category === c).length}
                </span>
              </>
            ),
          }))}
        >
          <UpgradeList rows={rows} timeReduction={timeReduction} free={free} onStart={onStart} />
        </Tabs>
      )}
    </Card>
  );
}

function UpgradeList({
  rows,
  timeReduction,
  free,
  onStart,
}: {
  rows: AvailableUpgrade[];
  timeReduction: Partial<Record<Pool, number>>;
  free: (pool: Pool) => number;
  onStart: (u: AvailableUpgrade, count?: number) => void;
}) {
  if (rows.length === 0) return <p className="text-muted text-sm">No upgrades match.</p>;
  return (
    <ul className="flex flex-col divide-y divide-line">
      {rows.map((u) => (
        <Row
          key={stepOf(u)}
          artKey={u.item.key}
          level={Math.max(1, u.fromLevel)}
          name={u.item.name}
          levels={`${levelsText(u)}${u.count > 1 ? ` · ${u.count} ${u.fromLevel === 0 ? "to build" : "copies"}` : ""}`}
          detail={
            <>
              <Cost level={u.next} />
              <span>{timeText(u, timeReduction)}</span>
            </>
          }
          action={
            <StartButton
              upgrade={u}
              noWorker={free(u.pool) <= 0 && seconds(u.next, u.pool, timeReduction) > 0}
              several={seconds(u.next, u.pool, timeReduction) === 0 && u.count > 1}
              onStart={onStart}
            />
          }
        />
      ))}
    </ul>
  );
}

function Row({
  artKey,
  level,
  name,
  levels,
  detail,
  action,
}: {
  artKey: string;
  level: number;
  name: string;
  levels: string;
  detail: ReactNode;
  action: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 first:pt-0 last:pb-0">
      <GameIcon
        artKey={artKey}
        level={level}
        className="size-9"
        fallback={<span className="size-9 shrink-0" />}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">
          {name} <span className="font-normal text-muted text-sm tabular-nums">{levels}</span>
        </span>
        <span className="flex flex-wrap items-center gap-x-3 text-muted text-xs tabular-nums">
          {detail}
        </span>
      </span>
      <span className="flex items-center gap-2">{action}</span>
    </li>
  );
}

/** Start one (or, for instant upgrades like walls, several) of an upgrade. */
function StartButton({
  upgrade,
  noWorker,
  several = false,
  onStart,
}: {
  upgrade: AvailableUpgrade;
  noWorker: boolean;
  several?: boolean;
  onStart: (u: AvailableUpgrade, count?: number) => void;
}) {
  const [count, setCount] = useState(1);
  const label = `${upgrade.item.name} ${levelsText(upgrade)}`;
  return (
    <>
      {several && (
        <NumberInput
          aria-label={`How many: ${label}`}
          value={count}
          onValueChange={setCount}
          min={1}
          max={upgrade.count}
          className="w-28"
        />
      )}
      <Button
        variant="secondary"
        size="sm"
        aria-label={`${several || upgrade.next.durationSeconds === 0 ? "Upgrade" : "Start"} ${label}`}
        title={
          noWorker
            ? `No ${poolLabel(upgrade.pool, upgrade.item.village).toLowerCase()} free right now`
            : undefined
        }
        onClick={() => onStart(upgrade, several ? Math.min(count, upgrade.count) : 1)}
      >
        {upgrade.next.durationSeconds === 0 ? "Upgrade" : "Start"}
      </Button>
    </>
  );
}

function Cost({ level }: { level: UpgradeLevel }) {
  if (level.cost.length === 0) return <span>Free</span>;
  return (
    <>
      {level.cost.map((c) => (
        <span key={c.resource} className="inline-flex items-center gap-1">
          <ResourceIcon resource={c.resource} className="size-3.5" />
          {formatAmount(c.amount)}
        </span>
      ))}
    </>
  );
}

const seconds = (level: UpgradeLevel, pool: Pool, reduction: Partial<Record<Pool, number>>) =>
  Math.round(level.durationSeconds * (1 - Math.min(0.9, reduction[pool] ?? 0)));

const timeText = (u: AvailableUpgrade, reduction: Partial<Record<Pool, number>>) => {
  const s = seconds(u.next, u.pool, reduction);
  return s ? formatDuration(s) : "Instant";
};

/** Gems to finish now, as the end of a detail line; nothing when the game data has no prices. */
const gemsText = (gems: number | null) => (gems ? ` · ≈ ${formatWhole(gems)} gems to finish` : "");

/** One upgrade step of an item: a level, or a supercharge on top of `fromLevel`. */
const stepOf = (u: AvailableUpgrade) =>
  `${u.item.key}:${u.fromLevel}${u.supercharge ? `:s${u.supercharge}` : ""}`;

const levelsText = (u: AvailableUpgrade) =>
  u.supercharge
    ? `${u.fromLevel} · supercharge ${u.supercharge}`
    : u.fromLevel === 0
      ? "build new"
      : `${u.fromLevel} → ${u.next.level}`;

const endsAt = (unixSeconds: number) =>
  new Date(unixSeconds * 1000).toLocaleString(undefined, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });

/**
 * The plan's first upgrades that could start now, soonest first: each a copy's next level, so
 * nothing waits on another upgrade first.
 */
function suggestions(plan: Plan, available: AvailableUpgrade[]) {
  const byStep = new Map(available.map((u) => [stepOf(u), u]));
  const seen = new Set<string>();
  const out: { upgrade: AvailableUpgrade; startSeconds: number }[] = [];
  const tasks = Object.values(plan.schedule.pools)
    .flatMap((pool) => pool.workers.flatMap((w) => w.upgrades))
    .filter((t) => !t.inProgress)
    .sort((a, b) => a.startSeconds - b.startSeconds);
  for (const task of tasks) {
    const step = task.supercharge
      ? `${task.key}:${task.level}:s${task.supercharge}`
      : `${task.key}:${task.level - 1}`;
    const upgrade = byStep.get(step);
    if (!upgrade || seen.has(step)) continue;
    seen.add(step);
    out.push({ upgrade, startSeconds: task.startSeconds });
    if (out.length === NEXT_COUNT) break;
  }
  return out;
}
