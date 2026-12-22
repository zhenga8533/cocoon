import type { ClanMember } from "@cocoon/coc-api";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Users } from "lucide-react";
import { type ReactNode, useState } from "react";
import { GameIcon } from "../components/GameIcon";
import { PlayerLink } from "../components/TagLink";
import { formatAmount, ROLE_LABELS } from "../format";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";

type SortKey = "rank" | "name" | "townHall" | "trophies" | "donations" | "received";

/** How each column sorts, and which way it starts: biggest first, except rank and name. */
const SORTS: Record<SortKey, { value: (m: ClanMember) => number | string; ascending: boolean }> = {
  rank: { value: (m) => m.clanRank, ascending: true },
  name: { value: (m) => m.name.toLocaleLowerCase(), ascending: true },
  townHall: { value: (m) => m.townHallLevel ?? 0, ascending: false },
  trophies: { value: (m) => m.trophies, ascending: false },
  donations: { value: (m) => m.donations, ascending: false },
  received: { value: (m) => m.donationsReceived, ascending: false },
};

/** Leader first, then co-leaders, elders and members, for ties in other columns. */
const ROLE_ORDER: Record<string, number> = { leader: 0, coLeader: 1, admin: 2, member: 3 };

/** The clan's members as a table that sorts by any column. */
export function ClanMembers({
  members,
  townHall,
}: {
  members: ClanMember[];
  /** Show only members at this Town Hall. */
  townHall: number | null;
}) {
  const [sort, setSort] = useState<{ key: SortKey; ascending: boolean }>({
    key: "rank",
    ascending: true,
  });
  const shown = members
    .filter((m) => townHall === null || m.townHallLevel === townHall)
    .sort((a, b) => {
      const { value } = SORTS[sort.key];
      const x = value(a);
      const y = value(b);
      const order = x < y ? -1 : x > y ? 1 : 0;
      return (
        (sort.ascending ? order : -order) ||
        (ROLE_ORDER[a.role ?? ""] ?? 9) - (ROLE_ORDER[b.role ?? ""] ?? 9) ||
        a.clanRank - b.clanRank
      );
    });

  const header = (key: SortKey, label: ReactNode, className?: string) => {
    const active = sort.key === key;
    const Arrow = sort.ascending ? ChevronUp : ChevronDown;
    return (
      <th
        scope="col"
        aria-sort={active ? (sort.ascending ? "ascending" : "descending") : undefined}
        className={cn("py-2 pr-3 font-normal sm:pr-4", className)}
      >
        <button
          type="button"
          onClick={() =>
            setSort(
              active
                ? { key, ascending: !sort.ascending }
                : { key, ascending: SORTS[key].ascending },
            )
          }
          className={cn(
            "inline-flex min-h-6 min-w-6 items-center gap-0.5 rounded hover:text-fg focus-visible:outline-2 focus-visible:outline-gold",
            active && "text-fg",
          )}
        >
          {label}
          <Arrow aria-hidden className={cn("size-3.5", !active && "invisible")} />
        </button>
      </th>
    );
  };

  return (
    <Card
      title={townHall === null ? "Members" : `Town Hall ${townHall} members`}
      icon={<Users />}
      tone="sky"
    >
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full text-left text-sm">
          <thead className="text-muted">
            <tr className="border-line border-b">
              {header("rank", "#", "w-12")}
              {header("name", "Player")}
              {header("townHall", "TH", "max-sm:hidden")}
              {header("trophies", "Trophies")}
              {header("donations", "Donated", "text-right")}
              {header("received", "Received", "pr-0 text-right max-sm:hidden sm:pr-0")}
            </tr>
          </thead>
          <tbody>
            {shown.map((m) => (
              <tr key={m.tag} className="border-line border-b last:border-0">
                <td className="py-2 pr-3 tabular-nums sm:pr-4">
                  <span className="inline-flex items-center gap-0.5">
                    {m.clanRank}
                    <RankChange member={m} />
                  </span>
                </td>
                <td className="py-2 pr-3 sm:pr-4">
                  <PlayerLink
                    tag={m.tag}
                    underline={false}
                    className="group flex min-w-36 items-center gap-2 rounded focus-visible:outline-2 focus-visible:outline-gold"
                  >
                    {m.townHallLevel ? (
                      <GameIcon
                        artKey="town-hall"
                        level={m.townHallLevel}
                        className="size-8"
                        fallback={<span className="size-8 shrink-0" />}
                      />
                    ) : null}
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium group-hover:underline">{m.name}</span>
                      <span className="text-muted text-xs">
                        {m.role ? (ROLE_LABELS[m.role] ?? m.role) : m.tag}
                      </span>
                    </span>
                  </PlayerLink>
                </td>
                <td className="py-2 pr-3 tabular-nums max-sm:hidden sm:pr-4">
                  {m.townHallLevel ?? "—"}
                </td>
                <td className="py-2 pr-3 sm:pr-4">
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <LeagueIcon member={m} />
                    {formatAmount(m.trophies)}
                  </span>
                </td>
                <td className="py-2 pr-3 text-right tabular-nums sm:pr-4">
                  {formatAmount(m.donations)}
                </td>
                <td className="py-2 text-right text-muted tabular-nums max-sm:hidden">
                  {formatAmount(m.donationsReceived)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** Up or down the clan's trophy ranking since its last change, when the API says. */
function RankChange({ member }: { member: ClanMember }) {
  const before = member.previousClanRank;
  if (!before || before === member.clanRank) return null;
  const up = member.clanRank < before;
  const Arrow = up ? ArrowUp : ArrowDown;
  return (
    <span
      title={`${up ? "Up" : "Down"} from ${before}`}
      className={cn("inline-flex", up ? "text-accent" : "text-danger")}
    >
      <Arrow aria-hidden className="size-3" />
      <span className="sr-only">{`${up ? "up" : "down"} from ${before}`}</span>
    </span>
  );
}

function LeagueIcon({ member }: { member: ClanMember }) {
  const league = member.leagueTier ?? member.league;
  const src = league?.iconUrls?.small ?? league?.iconUrls?.tiny;
  if (!league || !src) return null;
  return <img src={src} alt="" title={league.name} className="size-5" />;
}
