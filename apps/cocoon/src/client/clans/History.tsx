import type { Clan, WarLogEntry } from "@cocoon/coc-api";
import { parseApiTime, warOutcome } from "@cocoon/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Castle, History, Lock, Users } from "lucide-react";
import { useState } from "react";
import type { ClanHistoryResponse, HistoryRaid, HistoryWar } from "../../shared/history";
import { useAccount } from "../account";
import { fetchHistory, trackClan } from "../api";
import { PlayerLink } from "../components/TagLink";
import { formatAmount } from "../format";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Skeleton } from "../ui/Skeleton";
import { type Stat, StatGrid } from "./StatGrid";
import { WarLog } from "./WarLog";

/** How many members and weekends show before "Show all". */
const FIRST = 15;
const FIRST_RAIDS = 8;

/** What Cocoon has recorded of the clan, or how to start recording it. */
export function HistorySection({ clan }: { clan: Clan }) {
  const history = useQuery({
    queryKey: ["clan-history", clan.tag],
    queryFn: () => fetchHistory(clan.tag),
  });
  if (history.isPending) return <Skeleton className="h-96 rounded-2xl" />;
  if (history.isError) {
    return (
      <Card title="Clan history" icon={<History />}>
        <p className="text-danger text-sm">{history.error.message}</p>
      </Card>
    );
  }
  if (history.data.trackedSince === null) return <NotRecorded clan={clan} />;
  return <ClanHistory history={history.data} />;
}

function NotRecorded({ clan }: { clan: Clan }) {
  const account = useAccount();
  const queryClient = useQueryClient();
  const track = useMutation({
    mutationFn: () => trackClan(clan.tag),
    onSuccess: (data) => queryClient.setQueryData(["clan-history", clan.tag], data),
  });
  return (
    <Card
      title="Clan history"
      icon={<History />}
      description={`Cocoon isn't recording ${clan.name} yet.`}
    >
      <p className="text-sm">
        The game only shows a clan's current war and the scores of past ones. Once a member signs
        in, Cocoon records every war as it's fought and every raid weekend, so you can see who
        attacks across months of wars.
      </p>
      {account.data ? (
        <div className="flex flex-col items-start gap-2">
          <Button onClick={() => track.mutate()} disabled={track.isPending}>
            {track.isPending ? "Starting…" : "Start recording"}
          </Button>
          {track.isError && <p className="text-danger text-sm">{track.error.message}</p>}
        </div>
      ) : (
        <p className="text-muted text-sm">
          Are you in this clan? Sign in with the button at the top of the page and Cocoon starts
          recording it.
        </p>
      )}
    </Card>
  );
}

export function ClanHistory({
  history,
  now = Date.now(),
}: {
  history: ClanHistoryResponse;
  now?: number;
}) {
  const since = history.trackedSince ? Date.parse(history.trackedSince) : now;
  const finished = history.wars.filter((war) => war.state === "warEnded");
  const outcomes = finished.map((war) => warOutcome(war.clan, war.opponentScore));
  const wins = outcomes.filter((o) => o === "win").length;
  const loot = history.raids.reduce((sum, raid) => sum + raid.capitalTotalLoot, 0);
  const stats: Stat[] = [
    {
      label: "Wars recorded",
      value: history.wars.length.toLocaleString(),
      note: finished.length ? `${wins} won of ${finished.length} finished` : undefined,
    },
    {
      label: "Raid weekends",
      value: history.raids.length.toLocaleString(),
    },
    {
      label: "Capital Gold looted",
      value: formatAmount(loot),
      note: history.raids.length ? "over those weekends" : undefined,
    },
    { label: "Members seen in war", value: history.members.length.toLocaleString() },
  ];

  return (
    <>
      <Card
        title="Clan history"
        icon={<History />}
        description={`Recording since ${date(since)}. Wars are checked about every half hour, raid weekends once a day.`}
      >
        <StatGrid stats={stats} />
        {history.warLogPrivate && (
          <p className="flex items-start gap-2 text-muted text-sm">
            <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
            The clan's war log is private, so its wars can't be recorded. A leader or co-leader can
            make it public in the clan's settings.
          </p>
        )}
      </Card>

      {history.members.length > 0 && <MemberRecords history={history} />}

      {history.wars.length > 0 && (
        <WarLog
          title="Recorded wars"
          entries={history.wars.map(toLogEntry)}
          description={(record) => `${history.wars.length} recorded: ${record}`}
        />
      )}

      {history.raids.length > 0 && <RaidWeekends raids={history.raids} />}

      {history.wars.length === 0 && history.raids.length === 0 && (
        <p className="text-muted text-sm">
          Nothing recorded yet. Wars show up here once the next one starts.
        </p>
      )}
    </>
  );
}

function MemberRecords({ history }: { history: ClanHistoryResponse }) {
  const [all, setAll] = useState(false);
  const shown = all ? history.members : history.members.slice(0, FIRST);
  const wars = history.wars.filter((war) => war.state === "warEnded").length;
  return (
    <Card
      title="War records"
      icon={<Users />}
      tone="danger"
      description={`Each member over the ${wars} finished ${wars === 1 ? "war" : "wars"} recorded, most stars first.`}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Members' war records</caption>
          <thead className="text-left text-muted text-xs">
            <tr>
              <th scope="col" className="py-2 font-normal">
                Member
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                Wars
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                Attacks
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                Stars
              </th>
              <th scope="col" className="py-2 text-right font-normal max-sm:hidden">
                Three-stars
              </th>
              <th scope="col" className="py-2 text-right font-normal max-sm:hidden">
                Avg destruction
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((m) => {
              const missed = m.available - m.attacks;
              return (
                <tr key={m.tag}>
                  <td className="max-w-0 truncate py-1.5">
                    <PlayerLink tag={m.tag}>{m.name}</PlayerLink>
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{m.wars}</td>
                  <td className="py-1.5 text-right tabular-nums">
                    {m.attacks}
                    <span className="text-muted">/{m.available}</span>
                    {missed > 0 && <span className="sr-only">, {missed} missed</span>}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{m.stars}</td>
                  <td className="py-1.5 text-right tabular-nums max-sm:hidden">{m.threeStars}</td>
                  <td className="py-1.5 text-right tabular-nums max-sm:hidden">
                    {m.attacks ? `${Math.round(m.destruction / m.attacks)}%` : "–"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {history.members.length > FIRST && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${history.members.length}`}
        </Button>
      )}
    </Card>
  );
}

function RaidWeekends({ raids }: { raids: HistoryRaid[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? raids : raids.slice(0, FIRST_RAIDS);
  return (
    <Card
      title="Recorded raid weekends"
      icon={<Castle />}
      tone="elixir"
      description={`${raids.length} ${raids.length === 1 ? "weekend" : "weekends"}, newest first.`}
    >
      <ol className="flex flex-col divide-y divide-line">
        {shown.map((raid) => {
          const start = parseApiTime(raid.startTime);
          return (
            <li
              key={raid.startTime}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm first:pt-0 last:pb-0"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">
                  {raid.state === "ongoing" ? "This weekend" : start ? date(start) : raid.startTime}
                </span>
                <span className="text-muted text-xs">
                  {raid.raiders} raiders · {raid.totalAttacks} attacks
                </span>
              </span>
              <span className="flex flex-col items-end tabular-nums">
                <span className="font-display text-base">
                  {formatAmount(raid.capitalTotalLoot)}
                </span>
                <span className="text-muted text-xs">
                  {raid.state === "ongoing"
                    ? "looted so far"
                    : `${(raid.offensiveReward + raid.defensiveReward).toLocaleString()} raid medals`}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      {raids.length > FIRST_RAIDS && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${raids.length}`}
        </Button>
      )}
    </Card>
  );
}

/** A recorded war in the shape the war log shows. */
function toLogEntry(war: HistoryWar): WarLogEntry {
  const side = (score: { stars: number; destructionPercentage: number }) => ({
    attacks: 0,
    stars: score.stars,
    destructionPercentage: score.destructionPercentage,
  });
  return {
    result: war.state === "warEnded" ? warOutcome(war.clan, war.opponentScore) : "live",
    endTime: war.endTime ?? war.id,
    teamSize: war.teamSize ?? 0,
    clan: side(war.clan),
    opponent: {
      ...side(war.opponentScore),
      ...(war.opponent.tag ? { tag: war.opponent.tag } : {}),
      ...(war.opponent.name ? { name: war.opponent.name } : {}),
      ...(war.opponent.badge ? { badgeUrls: { small: war.opponent.badge } } : {}),
    },
  };
}

const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { dateStyle: "medium" });
