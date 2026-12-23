import { normalizeTag, profileProgress, profileRush } from "@cocoon/core";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ChartGantt, History, Plus, Search } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { fetchPlayer } from "../api";
import { GameIcon } from "../components/GameIcon";
import { useGameData } from "../gameData";
import { RushCard } from "../planner/RushCard";
import { ArmyProgress } from "../players/ArmyProgress";
import { PlayerProfile } from "../players/PlayerProfile";
import { PlayerSkeleton } from "../players/PlayerSkeleton";
import { useRecentPlayers } from "../players/recentPlayers";
import { Button, buttonVariants } from "../ui/Button";
import { Card } from "../ui/Card";
import { Input } from "../ui/Input";
import { useTitle } from "../useTitle";
import { useVillageNames } from "../villageNames";
import { useVillages, villageSlug } from "../villages";

/** The tag the form suggests. */
const EXAMPLE_TAG = "#899QVV9";

/** Player lookup: the form, and the profile of the tag in the URL, if any. */
export function PlayerPage() {
  const params = useParams({ strict: false });
  const tag = params.tag ? normalizeTag(params.tag) : null;
  const navigate = useNavigate();
  const [input, setInput] = useState(tag ?? "");
  const [invalid, setInvalid] = useState(false);

  const player = useQuery({
    queryKey: ["player", tag],
    queryFn: () => fetchPlayer(tag as string),
    enabled: tag !== null,
  });
  const gameData = useGameData();
  const villages = useMemo(
    () => (player.data && gameData.data ? profileProgress(gameData.data, player.data) : []),
    [player.data, gameData.data],
  );
  const rush = useMemo(() => {
    if (!player.data || !gameData.data) return null;
    const { townHallLevel, heroes, troops, spells } = player.data;
    return profileRush(gameData.data, { townHallLevel, units: [...heroes, ...troops, ...spells] });
  }, [player.data, gameData.data]);
  useTitle(player.data?.name ?? (tag ? tag : "Player lookup"));

  const remember = useRecentPlayers((state) => state.remember);
  useEffect(() => {
    if (player.data) {
      const { tag, name, townHallLevel } = player.data;
      remember({ tag, name, townHallLevel });
      // A saved village goes by its player's name, kept current here.
      if (useVillages.getState().villages[tag]) useVillageNames.getState().remember(tag, name);
    }
  }, [player.data, remember]);

  function lookUp(value: string) {
    const normalized = normalizeTag(value);
    setInvalid(normalized === null);
    if (normalized) navigate({ to: "/players/$tag", params: { tag: normalized.slice(1) } });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    lookUp(input);
  }

  return (
    <>
      <h1 className="text-4xl text-game">Player lookup</h1>
      <Card
        title="Find a player"
        icon={<Search />}
        tone="sky"
        description="Public profile from the official Clash of Clans API, by player tag."
      >
        <form className="flex gap-2" onSubmit={submit}>
          <Input
            aria-label="Player tag"
            placeholder={EXAMPLE_TAG}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-invalid={invalid || (params.tag !== undefined && tag === null)}
            autoComplete="off"
            spellCheck={false}
          />
          <Button type="submit" disabled={player.isFetching}>
            {player.isFetching ? "Loading…" : "Look up"}
          </Button>
        </form>
        {tag === null && (
          <p className="text-muted text-sm">
            Find a tag under the name on a player's profile in the game. Or try{" "}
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
        {(invalid || (params.tag !== undefined && tag === null)) && (
          <p className="text-danger text-sm">That isn't a valid player tag.</p>
        )}
        {player.isError && <p className="text-danger text-sm">{player.error.message}</p>}
      </Card>

      {tag === null && <RecentPlayers />}
      {tag !== null && player.isPending && <PlayerSkeleton />}
      {player.data && (
        <>
          <PlayerProfile player={player.data} />
          <VillageLink tag={player.data.tag} />
          {rush && (
            <RushCard
              rush={rush}
              note="Heroes, pets, troops and spells against the max of the Town Hall below, weighted by upgrade time. Upgrades underway don't count yet: the profile shows the level before."
            />
          )}
          {villages.length > 0 && <ArmyProgress villages={villages} />}
        </>
      )}
    </>
  );
}

/** To the player's plan when their village is saved here, or to adding it. */
function VillageLink({ tag }: { tag: string }) {
  const saved = useVillages((state) => state.villages[tag] !== undefined);
  return saved ? (
    <Link
      to="/villages/$villageSlug"
      params={{ villageSlug: villageSlug(tag) }}
      className={buttonVariants({ className: "self-start" })}
    >
      <ChartGantt aria-hidden />
      Open plan
    </Link>
  ) : (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-muted text-sm">
      <Link to="/" hash="add" className={buttonVariants({ variant: "secondary", size: "sm" })}>
        <Plus aria-hidden />
        Add this village
      </Link>
      Is it yours? Paste its export to plan every upgrade.
    </p>
  );
}

/** The players looked up before in this browser, to open again in one click. */
function RecentPlayers() {
  const { items: players, clear } = useRecentPlayers();
  if (players.length === 0) return null;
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
        {players.map((p) => (
          <li key={p.tag}>
            <Link
              to="/players/$tag"
              params={{ tag: p.tag.slice(1) }}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/60 px-3 py-2 transition-colors hover:border-gold/60 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-gold"
            >
              <GameIcon
                artKey="town-hall"
                level={p.townHallLevel}
                alt={`Town Hall ${p.townHallLevel}`}
                className="size-10"
              />
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-display">{p.name}</span>
                <span className="text-muted text-xs">{p.tag}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
