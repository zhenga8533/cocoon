import type { Clan, ClanSummary } from "@cocoon/coc-api";
import { normalizeTag, townHallMix } from "@cocoon/core";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Castle,
  History,
  Search,
  Shield,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useMemo, useState } from "react";
import { fetchClan, searchClans } from "../api";
import { ActivitySection } from "../clans/Activity";
import { CapitalProgress } from "../clans/CapitalProgress";
import { ClanMembers } from "../clans/ClanMembers";
import { CLAN_SIZE, ClanProfile } from "../clans/ClanProfile";
import { CurrentWarSection, WarLogSection } from "../clans/ClanWars";
import { HistorySection } from "../clans/History";
import { LeagueSection } from "../clans/League";
import { RaidsSection } from "../clans/Raids";
import { useRecentClans } from "../clans/recentClans";
import { TownHallMix } from "../clans/TownHallMix";
import type { ClanView as View } from "../clans/views";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Input } from "../ui/Input";
import { Skeleton } from "../ui/Skeleton";
import { Tabs } from "../ui/Tabs";
import { useTitle } from "../useTitle";

/** The clan the form suggests. */
const EXAMPLE_TAG = "#2PP";

/**
 * Clan lookup: the form, then either the clan of the tag in the URL, or the clans whose name
 * matches `?name=`.
 */
export function ClanPage() {
  const params = useParams({ strict: false });
  const search: { name?: string; view?: View } = useSearch({ strict: false });
  const tag = params.tag ? normalizeTag(params.tag) : null;
  const name = tag ? undefined : search.name;
  const navigate = useNavigate();
  const [input, setInput] = useState(tag ?? name ?? "");
  const [problem, setProblem] = useState<string | null>(null);

  const clan = useQuery({
    queryKey: ["clan", tag],
    queryFn: () => fetchClan(tag as string),
    enabled: tag !== null,
  });
  const results = useQuery({
    queryKey: ["clan-search", name?.toLocaleLowerCase()],
    queryFn: () => searchClans(name as string),
    enabled: name !== undefined,
  });
  useTitle(clan.data?.name ?? tag ?? (name ? `Clans named “${name}”` : "Clan lookup"));

  const remember = useRecentClans((state) => state.remember);
  useEffect(() => {
    if (!clan.data) return;
    const { tag, name, clanLevel, badgeUrls } = clan.data;
    remember({ tag, name, clanLevel, ...(badgeUrls?.small ? { badge: badgeUrls.small } : {}) });
  }, [clan.data, remember]);

  /** A tag (with its #) opens that clan; anything else searches clan names. */
  function lookUp(value: string) {
    const text = value.trim();
    if (text.startsWith("#")) {
      const normalized = normalizeTag(text);
      setProblem(normalized ? null : "That isn't a valid clan tag.");
      if (normalized) navigate({ to: "/clans/$tag", params: { tag: normalized.slice(1) } });
      return;
    }
    if (text.length < 3) {
      setProblem("Enter a clan tag starting with #, or at least three letters of a clan's name.");
      return;
    }
    setProblem(null);
    navigate({ to: "/clans", search: { name: text } });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    lookUp(input);
  }

  const badTag = params.tag !== undefined && tag === null;
  const busy = clan.isFetching || results.isFetching;
  return (
    <>
      <h1 className="text-4xl text-game">Clan lookup</h1>
      <Card
        title="Find a clan"
        icon={<Search />}
        tone="sky"
        description="Public clan profile from the official Clash of Clans API, by tag or name."
      >
        <form className="flex gap-2" onSubmit={submit}>
          <Input
            aria-label="Clan tag or name"
            placeholder={`${EXAMPLE_TAG} or a clan name`}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-invalid={problem !== null || badTag}
            autoComplete="off"
            spellCheck={false}
          />
          <Button type="submit" disabled={busy}>
            {busy ? "Loading…" : "Look up"}
          </Button>
        </form>
        {tag === null && name === undefined && (
          <p className="text-muted text-sm">
            Find a clan's tag under its name in the game. Or try{" "}
            <Button
              variant="link"
              size="sm"
              onClick={() => {
                setInput(EXAMPLE_TAG);
                lookUp(EXAMPLE_TAG);
              }}
            >
              {EXAMPLE_TAG}
            </Button>
            .
          </p>
        )}
        {(problem || badTag) && (
          <p className="text-danger text-sm">{problem ?? "That isn't a valid clan tag."}</p>
        )}
        {clan.isError && <p className="text-danger text-sm">{clan.error.message}</p>}
        {results.isError && <p className="text-danger text-sm">{results.error.message}</p>}
      </Card>

      {tag === null && name === undefined && <RecentClans />}
      {name !== undefined && <SearchResults name={name} results={results} />}

      {tag !== null && clan.isPending && <ClanSkeleton />}
      {/* Keyed, so another clan starts with every member shown. */}
      {clan.data && (
        <ClanView
          key={clan.data.tag}
          clan={clan.data}
          view={search.view ?? "members"}
          onViewChange={(next) =>
            navigate({
              to: "/clans/$tag",
              params: { tag: clan.data.tag.slice(1) },
              search: next === "members" ? {} : { view: next },
              replace: true,
              // A section switch stays where the tabs are, rather than jumping to the top.
              resetScroll: false,
            })
          }
        />
      )}
    </>
  );
}

const VIEW_TABS = [
  { value: "members", label: <TabLabel icon={<Users />}>Members</TabLabel> },
  { value: "activity", label: <TabLabel icon={<Activity />}>Activity</TabLabel> },
  { value: "wars", label: <TabLabel icon={<Swords />}>Wars</TabLabel> },
  { value: "league", label: <TabLabel icon={<Trophy />}>League</TabLabel> },
  { value: "raids", label: <TabLabel icon={<Castle />}>Capital</TabLabel> },
  { value: "history", label: <TabLabel icon={<History />}>History</TabLabel> },
] as const;

function ClanView({
  clan,
  view,
  onViewChange,
}: {
  clan: Clan;
  view: View;
  onViewChange: (view: View) => void;
}) {
  const [townHall, setTownHall] = useState<number | null>(null);
  const mix = useMemo(() => townHallMix(clan.memberList), [clan]);
  return (
    <>
      <ClanProfile clan={clan} />
      <Tabs
        label="Clan sections"
        variant="underline"
        value={view}
        onValueChange={onViewChange}
        tabs={VIEW_TABS}
      >
        {view === "members" &&
          (clan.memberList.length > 0 ? (
            // On phones the Town Hall filter comes first, above the long member list.
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <ClanMembers members={clan.memberList} townHall={townHall} />
              <div className="max-lg:order-first">
                <TownHallMix mix={mix} selected={townHall} onSelect={setTownHall} />
              </div>
            </div>
          ) : (
            <p className="text-muted">This clan has no members.</p>
          ))}
        {view === "activity" && <ActivitySection clan={clan} />}
        {view === "wars" && (
          <>
            <CurrentWarSection clan={clan} />
            <WarLogSection clan={clan} />
          </>
        )}
        {view === "league" && <LeagueSection clan={clan} />}
        {view === "raids" && (
          <>
            <CapitalProgress clan={clan} />
            <RaidsSection clan={clan} />
          </>
        )}
        {view === "history" && <HistorySection clan={clan} />}
      </Tabs>
    </>
  );
}

function TabLabel({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <>
      <span aria-hidden className="contents">
        {icon}
      </span>
      {children}
    </>
  );
}

function SearchResults({
  name,
  results,
}: {
  name: string;
  results: { data?: ClanSummary[] | undefined; isPending: boolean };
}) {
  const asTag = normalizeTag(name);
  return (
    <Card title={`Clans named “${name}”`} icon={<Shield />}>
      {asTag && (
        <Link
          to="/clans/$tag"
          params={{ tag: asTag.slice(1) }}
          className="inline-flex items-center gap-1.5 self-start text-sm underline underline-offset-4 hover:text-fg"
        >
          Or open the clan tagged {asTag}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      )}
      {results.isPending ? (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {["a", "b", "c", "d"].map((key) => (
            <Skeleton key={key} className="h-16 rounded-xl" />
          ))}
        </ul>
      ) : results.data?.length ? (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {results.data.map((c) => (
            <li key={c.tag}>
              <ClanLink
                tag={c.tag}
                name={c.name}
                badge={c.badgeUrls?.small}
                detail={[
                  `Level ${c.clanLevel}`,
                  `${c.members}/${CLAN_SIZE}`,
                  c.location?.name,
                  c.warLeague && c.warLeague.name !== "Unranked" ? c.warLeague.name : undefined,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted text-sm">
          No clans have that name. Check the spelling, or use the clan's tag.
        </p>
      )}
    </Card>
  );
}

/** The clans looked up before in this browser, to open again in one click. */
function RecentClans() {
  const { items, clear } = useRecentClans();
  if (items.length === 0) return null;
  return (
    <Card
      title="Recent lookups"
      icon={<History />}
      actions={
        <Button variant="ghost" size="sm" onClick={clear}>
          Clear
        </Button>
      }
    >
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((c) => (
          <li key={c.tag}>
            <ClanLink
              tag={c.tag}
              name={c.name}
              badge={c.badge}
              detail={`${c.tag} · Level ${c.clanLevel}`}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function ClanLink({
  tag,
  name,
  badge,
  detail,
}: {
  tag: string;
  name: string;
  badge?: string | undefined;
  detail: string;
}) {
  return (
    <Link
      to="/clans/$tag"
      params={{ tag: tag.slice(1) }}
      className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/60 px-3 py-2 transition-colors hover:border-gold/60 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-gold"
    >
      {badge ? (
        <img src={badge} alt="" className="size-10 shrink-0 object-contain" />
      ) : (
        <Shield aria-hidden className="size-10 shrink-0 text-muted" />
      )}
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-display">{name}</span>
        <span className="text-muted text-xs">{detail}</span>
      </span>
    </Link>
  );
}

/** The shape of a clan, shown while it is fetched. */
function ClanSkeleton() {
  return (
    <section
      aria-label="Loading the clan"
      aria-busy
      className="flex flex-col gap-5 rounded-2xl border border-line bg-surface/85 p-5 shadow-card"
    >
      <div className="flex items-center gap-4">
        <Skeleton className="size-20 rounded-2xl" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-9 w-56 max-w-full rounded-lg" />
          <Skeleton className="h-4 w-72 max-w-full rounded" />
        </div>
      </div>
      <Skeleton className="h-10 rounded-lg" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {["a", "b", "c", "d"].map((key) => (
          <Skeleton key={key} className="h-16 rounded-xl" />
        ))}
      </div>
    </section>
  );
}
