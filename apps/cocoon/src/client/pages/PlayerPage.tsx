import { normalizeTag } from "@cocoon/core";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { Search, Shield } from "lucide-react";
import { type FormEvent, useState } from "react";
import { fetchPlayer } from "../api";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Input } from "../ui/Input";
import { useTitle } from "../useTitle";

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
  useTitle(player.data?.name ?? (tag ? tag : "Player lookup"));

  function submit(event: FormEvent) {
    event.preventDefault();
    const normalized = normalizeTag(input);
    setInvalid(normalized === null);
    if (normalized) navigate({ to: "/players/$tag", params: { tag: normalized.slice(1) } });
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
            placeholder="#2PP"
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
        {(invalid || (params.tag !== undefined && tag === null)) && (
          <p className="text-danger text-sm">That isn't a valid player tag.</p>
        )}
        {player.isError && <p className="text-danger text-sm">{player.error.message}</p>}
      </Card>

      {player.data && (
        <Card
          title={player.data.name}
          icon={<Shield />}
          tone="gold"
          description={
            <>
              {player.data.tag} · Town Hall {player.data.townHallLevel} ·{" "}
              {player.data.trophies.toLocaleString()} trophies
              {player.data.clan && <> · {player.data.clan.name}</>}
            </>
          }
        >
          {player.data.heroes.some((hero) => hero.village === "home") && (
            <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              {player.data.heroes
                .filter((hero) => hero.village === "home")
                .map((hero) => (
                  <li key={hero.name} className="rounded-lg bg-surface-2 px-3 py-2">
                    {hero.name}{" "}
                    <span className="text-muted tabular-nums">
                      {hero.level}/{hero.maxLevel}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
