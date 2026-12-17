import { normalizeTag } from "@cocoon/core";
import { useQuery } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { fetchPlayer } from "../api";
import { buttonClass, Card, inputClass } from "./Card";

export function PlayerLookup() {
  const inputId = useId();
  const [input, setInput] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  const player = useQuery({
    queryKey: ["player", tag],
    queryFn: () => fetchPlayer(tag as string),
    enabled: tag !== null,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const normalized = normalizeTag(input);
    setInvalid(normalized === null);
    setTag(normalized);
  }

  return (
    <Card title="Look up a player">
      <form className="flex gap-2" onSubmit={submit}>
        <label className="sr-only" htmlFor={inputId}>
          Player tag
        </label>
        <input
          id={inputId}
          className={inputClass}
          placeholder="#2PP"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          aria-invalid={invalid}
          autoComplete="off"
          spellCheck={false}
        />
        <button className={buttonClass} type="submit" disabled={player.isFetching}>
          {player.isFetching ? "Loading…" : "Look up"}
        </button>
      </form>

      {invalid && <p className="text-danger text-sm">That isn't a valid player tag.</p>}
      {player.isError && <p className="text-danger text-sm">{player.error.message}</p>}

      {player.data && (
        <div className="flex flex-col gap-3">
          <div>
            <p className="font-medium text-lg">{player.data.name}</p>
            <p className="text-muted text-sm">
              {player.data.tag} · Town Hall {player.data.townHallLevel} · {player.data.trophies}{" "}
              trophies
              {player.data.clan && <> · {player.data.clan.name}</>}
            </p>
          </div>
          {player.data.heroes.length > 0 && (
            <ul className="grid grid-cols-2 gap-2 text-sm">
              {player.data.heroes
                .filter((hero) => hero.village === "home")
                .map((hero) => (
                  <li key={hero.name} className="rounded-lg bg-surface-2 px-3 py-2">
                    {hero.name}{" "}
                    <span className="text-muted">
                      {hero.level}/{hero.maxLevel}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
