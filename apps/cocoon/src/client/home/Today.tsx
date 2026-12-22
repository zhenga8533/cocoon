import type { ClanWar, Player, RaidSeason } from "@cocoon/coc-api";
import {
  formatDuration,
  memberWarStatus,
  nextRaidWeekend,
  orientWar,
  parseApiTime,
  warOutcome,
} from "@cocoon/core";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Castle, ChevronRight, Star, Swords, TrendingUp, Trophy } from "lucide-react";
import type { ReactNode } from "react";
import type { Account } from "../../shared/account";
import type { LeagueSeason } from "../../shared/league";
import { ApiRequestError, fetchClanWar, fetchLeague, fetchPlayer, fetchRaids } from "../api";
import { ClanBadge } from "../clans/ClanBadge";
import type { ClanView } from "../clans/views";
import { formatAmount, formatWhole } from "../format";
import { useClock } from "../planner/live";
import { Card } from "../ui/Card";
import { Skeleton } from "../ui/Skeleton";

/** The signed-in player's day: their war, the raid weekend and their season, each in a card. */
export function Today({ account, now: at }: { account: Account; now?: number }) {
  const clock = useClock();
  const now = at ?? clock;
  const player = useQuery({
    queryKey: ["player", account.tag],
    queryFn: () => fetchPlayer(account.tag),
    refetchOnWindowFocus: true,
  });
  const clanTag = player.data?.clan?.tag;
  return (
    <section aria-labelledby="today" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 id="today" className="text-4xl text-game">
          Hi, {account.name}
        </h1>
        <p className="text-muted">
          {player.data?.clan
            ? `Your war, raid weekend and season in ${player.data.clan.name}.`
            : "Your war, raid weekend and season at a glance."}
        </p>
      </div>
      {player.isPending ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-44 rounded-2xl" />
        </div>
      ) : player.isError ? (
        <p className="text-danger text-sm">{player.error.message}</p>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:grid-cols-2 lg:grid-cols-3">
          {clanTag ? (
            <>
              <WarCard clanTag={clanTag} playerTag={account.tag} now={now} />
              <RaidCard clanTag={clanTag} playerTag={account.tag} now={now} />
            </>
          ) : (
            <Card title="Clan" icon={<Swords />} tone="danger">
              <p className="text-muted text-sm">
                You're not in a clan, so there's no war or raid weekend to show.
              </p>
            </Card>
          )}
          <SeasonCard player={player.data} />
        </div>
      )}
    </section>
  );
}

function WarCard({ clanTag, playerTag, now }: { clanTag: string; playerTag: string; now: number }) {
  const war = useQuery({
    queryKey: ["clan-war", clanTag],
    queryFn: () => fetchClanWar(clanTag),
    retry: false,
    refetchInterval: 120_000,
    refetchOnWindowFocus: true,
  });
  // League wars aren't the clan's current war, so the league is asked for when there's none,
  // or when the war log is private (the league may still answer).
  const notAtWar = war.data?.state === "notInWar" || war.isError;
  const league = useQuery({
    queryKey: ["clan-league", clanTag],
    queryFn: () => fetchLeague(clanTag),
    enabled: notAtWar,
    retry: false,
    refetchInterval: (query) => (query.state.data?.state === "inWar" ? 120_000 : false),
    refetchOnWindowFocus: true,
  });

  if (war.isPending || (notAtWar && league.isPending)) {
    return <Skeleton className="h-44 rounded-2xl" />;
  }
  const day = league.data ? leagueDay(league.data) : null;
  if (war.isError && !day) {
    const privateLog =
      war.error instanceof ApiRequestError && war.error.status === 403
        ? "The clan's war log is private, so its war can't be shown here. A leader or co-leader can make it public."
        : war.error.message;
    return (
      <Card title="War" icon={<Swords />} tone="danger">
        <p className="text-muted text-sm">{privateLog}</p>
      </Card>
    );
  }
  const shown = day?.war ?? (notAtWar ? null : war.data);
  const view: ClanView = day ? "league" : "wars";
  const title = day ? `League day ${day.day}` : "War";
  if (!shown) {
    return (
      <Card title="War" icon={<Swords />} tone="danger">
        <p className="text-muted text-sm">No war right now.</p>
        <OpenLink clanTag={clanTag} view="wars">
          War log
        </OpenLink>
      </Card>
    );
  }
  const oriented = orientWar(shown, clanTag);
  const clan = oriented.clan;
  const opponent = oriented.opponent;
  const perMember = oriented.attacksPerMember ?? (day ? 1 : 2);
  const mine = clan ? memberWarStatus(clan.members, playerTag, perMember) : null;
  const start = parseApiTime(oriented.startTime);
  const end = parseApiTime(oriented.endTime);
  const status =
    oriented.state === "preparation" && start
      ? `Battle day in ${until(start, now)}`
      : oriented.state === "inWar" && end
        ? `Ends in ${until(end, now)}`
        : oriented.state === "warEnded" && clan && opponent
          ? RESULT[warOutcome(clan, opponent)]
          : undefined;

  return (
    <Card
      title={title}
      icon={day ? <Trophy /> : <Swords />}
      tone={day ? "gold" : "danger"}
      description={status}
    >
      {clan && opponent && (
        <div className="flex items-center justify-between gap-3">
          <Side name={clan.name} badge={clan.badgeUrls} />
          <span className="flex shrink-0 items-center gap-1.5 font-display text-2xl tabular-nums">
            {clan.stars}
            <Star aria-label="stars to" className="size-5 fill-gold text-gold" />
            {opponent.stars}
          </span>
          <Side name={opponent.name} badge={opponent.badgeUrls} />
        </div>
      )}
      <p className="text-sm">
        {mine === null ? (
          <span className="text-muted">You're not in this war.</span>
        ) : mine.attacks < mine.allowed && oriented.state !== "warEnded" ? (
          <span className="font-medium text-gold-text">
            {mine.allowed - mine.attacks} of {mine.allowed}{" "}
            {mine.allowed === 1 ? "attack" : "attacks"} left
          </span>
        ) : (
          <span>
            You made {mine.attacks} of {mine.allowed} {mine.allowed === 1 ? "attack" : "attacks"}{" "}
            for {mine.stars} {mine.stars === 1 ? "star" : "stars"}.
          </span>
        )}
      </p>
      <OpenLink clanTag={clanTag} view={view}>
        {day ? "League" : "War"}
      </OpenLink>
    </Card>
  );
}

const RESULT = { win: "Won", lose: "Lost", tie: "Drawn" } as const;

/** The league day being fought, or else the one being prepared, or the last one. */
function leagueDay(season: LeagueSeason) {
  if (season.state === "notInWar") return null;
  const days = season.rounds.flatMap((round, i) =>
    round.ours ? [{ day: i + 1, war: round.ours as ClanWar }] : [],
  );
  return (
    days.find((d) => d.war.state === "inWar") ??
    days.find((d) => d.war.state === "preparation") ??
    days.at(-1) ??
    null
  );
}

function RaidCard({
  clanTag,
  playerTag,
  now,
}: {
  clanTag: string;
  playerTag: string;
  now: number;
}) {
  const raids = useQuery({
    queryKey: ["clan-raids", clanTag],
    queryFn: () => fetchRaids(clanTag),
    retry: false,
    refetchInterval: (query) => (query.state.data?.[0]?.state === "ongoing" ? 300_000 : false),
    refetchOnWindowFocus: true,
  });
  if (raids.isPending) return <Skeleton className="h-44 rounded-2xl" />;
  if (raids.isError) {
    return (
      <Card title="Raid weekend" icon={<Castle />} tone="elixir">
        <p className="text-danger text-sm">{raids.error.message}</p>
      </Card>
    );
  }
  const latest: RaidSeason | undefined = raids.data[0];
  const ongoing = latest?.state === "ongoing";
  const end = parseApiTime(latest?.endTime);
  const me = latest?.members.find((m) => m.tag === playerTag);
  const limit = me ? me.attackLimit + me.bonusAttackLimit : 5;
  const next = nextRaidWeekend(now);

  return (
    <Card
      title="Raid weekend"
      icon={<Castle />}
      tone="elixir"
      description={
        ongoing && end ? `Ends in ${until(end, now)}` : `Next starts in ${until(next.start, now)}`
      }
    >
      {latest ? (
        <dl className="grid grid-cols-2 gap-2">
          <Figure
            label={ongoing ? "Clan loot so far" : "Last weekend's loot"}
            value={formatAmount(latest.capitalTotalLoot)}
          />
          <Figure label="Your loot" value={formatAmount(me?.capitalResourcesLooted ?? 0)} />
        </dl>
      ) : (
        <p className="text-muted text-sm">No raid weekends yet.</p>
      )}
      {ongoing && (
        <p className="text-sm">
          {(me?.attacks ?? 0) < limit ? (
            <span className="font-medium text-gold-text">
              {limit - (me?.attacks ?? 0)} of {limit} attacks left
            </span>
          ) : (
            <span>You've made all {limit} attacks.</span>
          )}
        </p>
      )}
      <OpenLink clanTag={clanTag} view="raids">
        Raids
      </OpenLink>
    </Card>
  );
}

function SeasonCard({ player }: { player: Player }) {
  return (
    <Card title="This season" icon={<TrendingUp />} tone="sky">
      <dl className="grid grid-cols-2 gap-2">
        <Figure label="Donated" value={formatWhole(player.donations ?? 0)} />
        <Figure label="Received" value={formatWhole(player.donationsReceived ?? 0)} />
        <Figure label="Attacks won" value={formatWhole(player.attackWins ?? 0)} />
        <Figure label="Trophies" value={formatWhole(player.trophies)} />
      </dl>
      <Link
        to="/players/$tag"
        params={{ tag: player.tag.slice(1) }}
        className="inline-flex items-center gap-1 self-start text-accent text-sm hover:underline"
      >
        Your profile
        <ChevronRight aria-hidden className="size-4" />
      </Link>
    </Card>
  );
}

function Figure({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col rounded-xl bg-surface-2/80 px-3 py-2">
      <dt className="text-muted text-xs">{label}</dt>
      <dd className="font-display text-xl tabular-nums">{value}</dd>
    </div>
  );
}

function Side({
  name,
  badge,
}: {
  name: string | undefined;
  badge: { small?: string | undefined } | null | undefined;
}) {
  return (
    <span className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
      <ClanBadge urls={badge} className="size-9 shrink-0" />
      <span className="w-full truncate text-xs">{name ?? "Unknown"}</span>
    </span>
  );
}

function OpenLink({
  clanTag,
  view,
  children,
}: {
  clanTag: string;
  view: ClanView;
  children: ReactNode;
}) {
  return (
    <Link
      to="/clans/$tag"
      params={{ tag: clanTag.slice(1) }}
      search={view === "members" ? {} : { view }}
      className="inline-flex items-center gap-1 self-start text-accent text-sm hover:underline"
    >
      {children}
      <ChevronRight aria-hidden className="size-4" />
    </Link>
  );
}

const until = (ms: number, now: number) => formatDuration(Math.max(0, (ms - now) / 1000));
