import type { Clan, ClanMember, RaidClan, RaidDistrict, RaidSeason } from "@cocoon/coc-api";
import { capitalsDestroyed, formatDuration, parseApiTime, raidParticipation } from "@cocoon/core";
import { useQuery } from "@tanstack/react-query";
import { Castle, ShieldHalf, Swords, Users } from "lucide-react";
import { useState } from "react";
import { fetchRaids } from "../api";
import { ClanLink, PlayerLink } from "../components/TagLink";
import { formatAmount } from "../format";
import { Card } from "../ui/Card";
import { Skeleton } from "../ui/Skeleton";
import { Tabs } from "../ui/Tabs";
import { ClanBadge } from "./ClanBadge";
import { NameList } from "./NameList";
import { type Stat, StatGrid } from "./StatGrid";

/** The clan's raid weekends: this one or the last, and the ones before it. */
export function RaidsSection({ clan }: { clan: Clan }) {
  const raids = useQuery({
    queryKey: ["clan-raids", clan.tag],
    queryFn: () => fetchRaids(clan.tag),
    // Loot adds up over the weekend.
    refetchInterval: (query) => (query.state.data?.[0]?.state === "ongoing" ? 300_000 : false),
  });
  if (raids.isPending) return <Skeleton className="h-96 rounded-2xl" />;
  if (raids.isError) {
    return (
      <Card title="Raid weekends" icon={<Castle />} tone="elixir">
        <p className="text-danger text-sm">{raids.error.message}</p>
      </Card>
    );
  }
  if (raids.data.length === 0) {
    return (
      <Card title="Raid weekends" icon={<Castle />} tone="elixir">
        <p className="text-muted text-sm">{clan.name} hasn't raided any capitals yet.</p>
      </Card>
    );
  }
  return <Raids seasons={raids.data} roster={clan.memberList} />;
}

export function Raids({
  seasons,
  roster,
  now = Date.now(),
}: {
  seasons: readonly RaidSeason[];
  roster: readonly ClanMember[];
  now?: number;
}) {
  const [picked, setPicked] = useState(0);
  const season = seasons[picked] ?? seasons[0];
  if (!season) return null;
  return (
    <Tabs
      label="Raid weekends"
      value={String(picked)}
      onValueChange={(value) => setPicked(Number(value))}
      tabs={seasons.map((s, i) => ({ value: String(i), label: weekendName(s) }))}
    >
      <RaidWeekend season={season} roster={roster} now={now} />
    </Tabs>
  );
}

function RaidWeekend({
  season,
  roster,
  now,
}: {
  season: RaidSeason;
  roster: readonly ClanMember[];
  now: number;
}) {
  const ongoing = season.state === "ongoing";
  const start = parseApiTime(season.startTime);
  const end = parseApiTime(season.endTime);
  const { raiders, idle, attacks } = raidParticipation(roster, season.members);
  const stats: Stat[] = [
    {
      label: "Capital Gold looted",
      value: formatAmount(season.capitalTotalLoot),
      note: attacks
        ? `${formatAmount(Math.round(season.capitalTotalLoot / attacks))} an attack`
        : undefined,
    },
    {
      label: "Attacks",
      value: season.totalAttacks.toLocaleString(),
      note: `${raiders.length} ${raiders.length === 1 ? "raider" : "raiders"}`,
    },
    {
      label: "Capitals destroyed",
      value: capitalsDestroyed(season.attackLog).toLocaleString(),
      note: `of ${season.attackLog.length} raided`,
    },
    { label: "Districts destroyed", value: season.enemyDistrictsDestroyed.toLocaleString() },
  ];
  if (!ongoing) {
    stats.push(
      {
        label: "Offense reward",
        value: season.offensiveReward.toLocaleString(),
        note: "raid medals",
      },
      {
        label: "Defense reward",
        value: season.defensiveReward.toLocaleString(),
        note: "raid medals",
      },
    );
  }

  return (
    <>
      <Card
        title={ongoing ? "Raid weekend" : "Raid weekend over"}
        icon={<Castle />}
        tone="elixir"
        description={[
          start && end ? `${day(start)} – ${day(end)}` : undefined,
          ongoing && end ? `Ends in ${formatDuration(Math.max(0, (end - now) / 1000))}` : undefined,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <StatGrid stats={stats} />
        {ongoing && idle.length > 0 && (
          <NameList
            label="Haven't raided"
            items={idle.map((m) => ({
              key: m.tag,
              name: <PlayerLink tag={m.tag}>{m.name}</PlayerLink>,
            }))}
          />
        )}
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
        <Card
          title="Raiders"
          icon={<Users />}
          description={`${raiders.length} members · ${attacks.toLocaleString()} attacks`}
        >
          {raiders.length === 0 ? (
            <p className="text-muted text-sm">Nobody has raided yet.</p>
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">Raiders by Capital Gold looted</caption>
              <thead className="text-left text-muted text-xs">
                <tr>
                  <th scope="col" className="w-8 py-2 font-normal">
                    #
                  </th>
                  <th scope="col" className="py-2 font-normal">
                    Member
                  </th>
                  <th scope="col" className="py-2 text-right font-normal">
                    Attacks
                  </th>
                  <th scope="col" className="py-2 text-right font-normal">
                    Looted
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {raiders.map((r, i) => (
                  <tr key={r.tag}>
                    <td className="py-1.5 text-muted tabular-nums">{i + 1}</td>
                    <td className="max-w-0 truncate py-1.5">
                      <PlayerLink tag={r.tag}>{r.name}</PlayerLink>
                    </td>
                    <td className="py-1.5 text-right tabular-nums">
                      {r.attacks}
                      <span className="text-muted">/{r.attackLimit + r.bonusAttackLimit}</span>
                    </td>
                    <td className="py-1.5 text-right tabular-nums">
                      {r.capitalResourcesLooted.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <div className="flex flex-col gap-6">
          <Card
            title="Capitals raided"
            icon={<Swords />}
            tone="danger"
            description={`${season.enemyDistrictsDestroyed} districts destroyed`}
          >
            {season.attackLog.length === 0 ? (
              <p className="text-muted text-sm">No capitals raided yet.</p>
            ) : (
              <ol className="flex flex-col divide-y divide-line">
                {season.attackLog.map((raid) => (
                  <RaidRow key={raid.defender.tag} clan={raid.defender} log={raid} />
                ))}
              </ol>
            )}
          </Card>
          <Card
            title="Defenses"
            icon={<ShieldHalf />}
            tone="sky"
            description="Clans that raided this capital. More attacks needed is a better defense."
          >
            {season.defenseLog.length === 0 ? (
              <p className="text-muted text-sm">Nobody has raided this capital yet.</p>
            ) : (
              <ol className="flex flex-col divide-y divide-line">
                {season.defenseLog.map((raid) => (
                  <RaidRow key={raid.attacker.tag} clan={raid.attacker} log={raid} />
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

/** One raid on one capital: who, how far it got, in how many attacks, and what's left. */
function RaidRow({
  clan,
  log,
}: {
  clan: RaidClan;
  log: {
    attackCount: number;
    districtCount: number;
    districtsDestroyed: number;
    districts: RaidDistrict[];
  };
}) {
  // A finished raid needs no more detail; an unfinished one, what's left standing.
  const standing = log.districts.filter((d) => d.destructionPercent < 100);
  return (
    <li className="flex flex-col gap-1 py-2">
      <div className="flex items-center gap-3">
        <ClanBadge urls={clan.badgeUrls} />
        <span className="flex min-w-0 flex-1 flex-col">
          <ClanLink tag={clan.tag} className="truncate text-sm">
            {clan.name}
          </ClanLink>
          <span className="text-muted text-xs">Capital level {clan.level}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end text-sm tabular-nums">
          <span>
            {log.districtsDestroyed}/{log.districtCount} districts
          </span>
          <span className="text-muted text-xs">{log.attackCount} attacks</span>
        </span>
      </div>
      {standing.length > 0 && (
        <p className="text-muted text-xs">
          Still standing:{" "}
          {standing
            .map((d) =>
              d.destructionPercent > 0 ? `${d.name} (${d.destructionPercent}%)` : d.name,
            )
            .join(", ")}
        </p>
      )}
    </li>
  );
}

const day = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });

function weekendName(season: RaidSeason) {
  if (season.state === "ongoing") return "This weekend";
  const start = parseApiTime(season.startTime);
  return start ? day(start) : season.startTime.slice(0, 8);
}
