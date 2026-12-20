import type { Clan } from "@cocoon/coc-api";
import { leagueStandings, warOutcome } from "@cocoon/core";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Star, Trophy } from "lucide-react";
import { useState } from "react";
import type { LeagueSeason } from "../../shared/league";
import { fetchLeague } from "../api";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { Skeleton } from "../ui/Skeleton";
import { Tabs } from "../ui/Tabs";
import { ClanBadge } from "./ClanBadge";
import { CurrentWar } from "./CurrentWar";

/** The clan's Clan War League group this month, or a note that it isn't in one. */
export function LeagueSection({ clan }: { clan: Clan }) {
  const league = useQuery({
    queryKey: ["clan-league", clan.tag],
    queryFn: () => fetchLeague(clan.tag),
    // Catch up with the day's war while it's being fought.
    refetchInterval: (query) => (query.state.data?.state === "inWar" ? 120_000 : false),
  });
  if (league.isPending) return <Skeleton className="h-96 rounded-2xl" />;
  if (league.isError) {
    return (
      <Card title="Clan War League" icon={<Trophy />} tone="gold">
        <p className="text-danger text-sm">{league.error.message}</p>
      </Card>
    );
  }
  if (league.data.state === "notInWar" || league.data.clans.length === 0) {
    return (
      <Card title="Clan War League" icon={<Trophy />} tone="gold">
        <p className="text-muted text-sm">
          {clan.name} isn't in a league group right now. Clan War League runs at the start of each
          month; its group, standings and wars show here once the clan signs up.
        </p>
      </Card>
    );
  }
  return <League season={league.data} clanTag={clan.tag} />;
}

const DAY_MARK = { win: "W", lose: "L", tie: "D" } as const;

/** The group's standings, then the clan's war on each day of the league. */
export function League({
  season,
  clanTag,
  now = Date.now(),
}: {
  season: LeagueSeason;
  clanTag: string;
  now?: number;
}) {
  const table = leagueStandings(
    season.clans.map((c) => c.tag),
    season.rounds.flatMap((round) => round.wars),
  );
  const clans = new Map(season.clans.map((c) => [c.tag, c]));
  const days = season.rounds.flatMap((round, i) =>
    round.ours ? [{ day: i + 1, war: round.ours }] : [],
  );
  // The day being fought, or else the latest drawn.
  const current = days.find((d) => d.war.state === "inWar") ?? days.at(-1);
  const [picked, setPicked] = useState(current?.day);
  const shown = days.find((d) => d.day === picked) ?? current;
  const played = days.filter((d) => d.war.state !== "preparation").length;

  return (
    <>
      <Card
        title="Clan War League"
        icon={<Trophy />}
        tone="gold"
        description={[
          seasonName(season.season),
          season.state === "ended"
            ? "Final standings"
            : played > 0
              ? `Day ${played} of ${season.rounds.length}`
              : "Preparation day",
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">League standings</caption>
            <thead className="text-left text-muted text-xs">
              <tr>
                <th scope="col" className="w-8 py-2 font-normal">
                  #
                </th>
                <th scope="col" className="py-2 font-normal">
                  Clan
                </th>
                <th scope="col" className="py-2 text-right font-normal">
                  Stars
                </th>
                <th scope="col" className="py-2 text-right font-normal">
                  Won
                </th>
                <th scope="col" className="py-2 text-right font-normal max-sm:hidden">
                  Avg. destruction
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {table.map((row, i) => {
                const clan = clans.get(row.tag);
                const own = row.tag === clanTag;
                return (
                  <tr
                    key={row.tag}
                    aria-current={own ? "true" : undefined}
                    className={cn(own && "bg-gold/10 font-medium")}
                  >
                    <td className="py-2 pl-1 text-muted tabular-nums">{i + 1}</td>
                    <td className="py-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <ClanBadge urls={clan?.badgeUrls} className="size-7" />
                        {own ? (
                          <span className="truncate">{clan?.name ?? row.tag}</span>
                        ) : (
                          <Link
                            to="/clans/$tag"
                            params={{ tag: row.tag.slice(1) }}
                            className="truncate hover:underline"
                          >
                            {clan?.name ?? row.tag}
                          </Link>
                        )}
                      </span>
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        {row.stars}
                        <Star aria-hidden className="size-3.5 fill-gold text-gold" />
                      </span>
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {row.wins}
                      <span className="text-muted">/{row.wins + row.losses + row.ties}</span>
                    </td>
                    <td className="py-2 pr-1 text-right tabular-nums max-sm:hidden">
                      {row.played ? `${(row.destruction / row.played).toFixed(1)}%` : "–"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-muted text-xs">
          A won war adds 10 stars to the stars it took; destruction breaks ties.
        </p>
      </Card>

      {shown && (
        <Tabs
          label="League days"
          value={String(shown.day)}
          onValueChange={(value) => setPicked(Number(value))}
          tabs={days.map(({ day, war }) => ({
            value: String(day),
            label:
              war.state === "warEnded" && war.clan && war.opponent
                ? `Day ${day} · ${DAY_MARK[warOutcome(war.clan, war.opponent)]}`
                : `Day ${day}`,
          }))}
        >
          <CurrentWar war={shown.war} label={`Day ${shown.day}`} now={now} />
        </Tabs>
      )}
    </>
  );
}

/** "2026-12" as "December 2026". */
function seasonName(season: string | null | undefined) {
  const match = season?.match(/^(\d{4})-(\d{2})/);
  if (!match) return undefined;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)).toLocaleDateString(
    undefined,
    { month: "long", year: "numeric", timeZone: "UTC" },
  );
}
