import { normalizeTag, profileProgress } from "@cocoon/core";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { fetchPlayer } from "../api";
import { useGameData } from "../gameData";
import { ArmyProgress } from "../players/ArmyProgress";
import { PlayerProfile } from "../players/PlayerProfile";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Input } from "../ui/Input";
import { useTitle } from "../useTitle";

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
  useTitle(player.data?.name ?? (tag ? tag : "Player lookup"));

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

      {player.data && (
        <>
          <PlayerProfile player={player.data} />
          {villages.length > 0 && <ArmyProgress villages={villages} />}
        </>
      )}
    </>
  );
}
