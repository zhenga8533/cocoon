import type { Clan } from "@cocoon/coc-api";
import { useQuery } from "@tanstack/react-query";
import { Activity, ArrowDown, ArrowUp, UserMinus } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { ClanActivityResponse, MemberActivity } from "../../shared/activity";
import { fetchActivity } from "../api";
import { PlayerLink } from "../components/TagLink";
import { formatAmount, ROLE_LABELS } from "../format";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { Skeleton } from "../ui/Skeleton";
import { NotRecorded } from "./History";
import { seasonName } from "./League";
import { type Stat, StatGrid } from "./StatGrid";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** A member with nothing seen for this long is called quiet. */
const QUIET = 7 * DAY;

/** Who's active in the clan, from what Cocoon has recorded, or how to start recording it. */
export function ActivitySection({ clan }: { clan: Clan }) {
  const activity = useQuery({
    queryKey: ["clan-activity", clan.tag],
    queryFn: () => fetchActivity(clan.tag),
  });
  if (activity.isPending) return <Skeleton className="h-96 rounded-2xl" />;
  if (activity.isError) {
    return (
      <Card title="Clan activity" icon={<Activity />}>
        <p className="text-danger text-sm">{activity.error.message}</p>
      </Card>
    );
  }
  if (activity.data.trackedSince === null) {
    return <NotRecorded clan={clan} title="Clan activity" icon={<Activity />} />;
  }
  return <ClanActivity activity={activity.data} />;
}

type SortKey = "active" | "donations" | "games" | "capital" | "lastSeason";

/** When a member was last seen playing, or, if never, when Cocoon first saw them. */
const lastSeen = (m: MemberActivity) => Date.parse(m.activeAt ?? m.firstSeen);

const SORTS: Record<SortKey, (m: MemberActivity) => number> = {
  // Members never seen playing sort below everyone who has been.
  active: (m) => (m.activeAt ? Date.parse(m.activeAt) : 0),
  donations: (m) => m.donations,
  games: (m) => m.clanGames ?? -1,
  capital: (m) => m.capital?.gold ?? -1,
  lastSeason: (m) => m.lastSeason?.donations ?? -1,
};

export function ClanActivity({
  activity,
  now = Date.now(),
}: {
  activity: ClanActivityResponse;
  now?: number;
}) {
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({
    key: "active",
    descending: true,
  });
  const { members, games } = activity;
  const sorted = [...members].sort((a, b) => {
    const diff = SORTS[sort.key](a) - SORTS[sort.key](b);
    return (sort.descending ? -diff : diff) || a.name.localeCompare(b.name);
  });
  const activeToday = members.filter((m) => m.activeAt && now - Date.parse(m.activeAt) < DAY);
  const quiet = members.filter((m) => now - lastSeen(m) >= QUIET);
  const gamesName = seasonName(games.month) ?? games.month;
  const gamesPoints = members.reduce((sum, m) => sum + (m.clanGames ?? 0), 0);
  const stats: Stat[] = [
    {
      label: "Active today",
      value: activeToday.length.toLocaleString(),
      note: `of ${members.length} members`,
    },
    {
      label: "Quiet for a week",
      value: quiet.length.toLocaleString(),
      note: "nothing seen in 7 days",
    },
    {
      label: "Donated this season",
      value: formatAmount(members.reduce((sum, m) => sum + m.donations, 0)),
    },
    {
      label: "Clan Games points",
      value: formatAmount(gamesPoints),
      note: `${gamesName}${games.running ? ", so far" : ""}`,
    },
  ];

  const header = (key: SortKey, label: ReactNode, className?: string) => {
    const current = sort.key === key;
    return (
      <th
        scope="col"
        aria-sort={current ? (sort.descending ? "descending" : "ascending") : undefined}
        className={cn("py-2 text-right font-normal", className)}
      >
        <button
          type="button"
          onClick={() => setSort({ key, descending: current ? !sort.descending : true })}
          className={cn(
            "inline-flex min-h-6 min-w-6 items-center gap-1 rounded hover:text-fg focus-visible:outline-2 focus-visible:outline-gold",
            current && "text-fg",
          )}
        >
          {label}
          {current &&
            (sort.descending ? (
              <ArrowDown aria-hidden className="size-3" />
            ) : (
              <ArrowUp aria-hidden className="size-3" />
            ))}
        </button>
      </th>
    );
  };

  return (
    <>
      <Card
        title="Clan activity"
        info={
          <>
            A member counts as active when Cocoon sees their donations, attacks, war stars,
            upgrades, Clan Games or Capital Gold go up. The member list is checked about every half
            hour and each profile about twice a day, so it fills in over the first day.
          </>
        }
        icon={<Activity />}
        description={`Watching since ${date(Date.parse(activity.trackedSince ?? new Date(now).toISOString()))}.`}
      >
        <StatGrid stats={stats} />
      </Card>

      <Card
        title="Members"
        info={
          <>
            Donated shows donations given (and, on wider screens, received) this season. A dash
            means Cocoon hasn't seen enough yet: Clan Games need a look from before the games began.
          </>
        }
        icon={<Activity />}
        tone="sky"
        description={`Pick a column to sort by it. Clan Games are ${gamesName}'s${games.running ? " (on now)" : ""}; Capital Gold is what each contributed over the last 30 days.`}
      >
        {members.length === 0 ? (
          <p className="text-muted text-sm">
            Nothing recorded yet. Members show up after the next check, within half an hour.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Members' activity</caption>
              <thead className="text-left text-muted text-xs">
                <tr>
                  <th scope="col" className="py-2 font-normal">
                    Member
                  </th>
                  {header(
                    "active",
                    <>
                      <span className="max-sm:hidden">Last active</span>
                      <span className="sm:hidden">Active</span>
                    </>,
                  )}
                  {header("donations", "Donated")}
                  {header("games", "Games")}
                  {header("capital", "Capital Gold", "max-sm:hidden")}
                  {header("lastSeason", "Last season", "max-md:hidden")}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sorted.map((m) => {
                  const quietFor = now - lastSeen(m);
                  return (
                    <tr key={m.tag}>
                      <td className="max-w-0 py-1.5">
                        <span className="flex min-w-0 flex-col">
                          <PlayerLink tag={m.tag} className="truncate">
                            {m.name}
                          </PlayerLink>
                          <span className="truncate text-muted text-xs">
                            {[
                              m.role ? ROLE_LABELS[m.role] : undefined,
                              m.townHallLevel ? `TH${m.townHallLevel}` : undefined,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                      </td>
                      <td
                        className={cn(
                          "py-1.5 text-right tabular-nums",
                          quietFor >= QUIET && "font-medium text-danger",
                        )}
                      >
                        {m.activeAt ? (
                          <>
                            {ago(quietFor)}
                            <span className="max-sm:sr-only"> ago</span>
                          </>
                        ) : (
                          <>
                            <span className="max-sm:sr-only">None in </span>
                            {ago(quietFor)}
                            <span aria-hidden className="sm:hidden">
                              +
                            </span>
                          </>
                        )}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">
                        {formatAmount(m.donations)}
                        <span className="text-muted max-sm:sr-only">
                          /{formatAmount(m.received)}
                          <span className="sr-only"> received</span>
                        </span>
                      </td>
                      <td className="py-1.5 text-right tabular-nums">
                        {m.clanGames === null ? "–" : formatAmount(m.clanGames)}
                      </td>
                      <td className="py-1.5 text-right tabular-nums max-sm:hidden">
                        {m.capital ? formatAmount(m.capital.gold) : "–"}
                      </td>
                      <td className="py-1.5 pr-1 text-right tabular-nums max-md:hidden">
                        {m.lastSeason ? (
                          <>
                            {formatAmount(m.lastSeason.donations)}
                            <span className="text-muted">
                              /{formatAmount(m.lastSeason.received)}
                            </span>
                          </>
                        ) : (
                          "–"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {activity.left.length > 0 && (
        <Card
          title="Recently left"
          icon={<UserMinus />}
          tone="danger"
          description="Members who left in the last 30 days."
        >
          <ul className="flex flex-col divide-y divide-line text-sm">
            {activity.left.map((m) => (
              <li key={m.tag} className="flex items-center justify-between gap-3 py-2">
                <PlayerLink tag={m.tag} className="truncate">
                  {m.name}
                </PlayerLink>
                <span className="shrink-0 text-muted text-xs">{date(Date.parse(m.leftAt))}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

/** A span of time, roughly: "12m", "5h", "3d". */
function ago(ms: number) {
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / 60_000))}m`;
  if (ms < 2 * DAY) return `${Math.round(ms / HOUR)}h`;
  return `${Math.floor(ms / DAY)}d`;
}

const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { dateStyle: "medium" });
