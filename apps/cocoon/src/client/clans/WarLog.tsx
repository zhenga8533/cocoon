import type { WarLogEntry } from "@cocoon/coc-api";
import { parseApiTime, warRecord } from "@cocoon/core";
import { Link } from "@tanstack/react-router";
import { ScrollText, Shield, Star } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";

/** How many wars show before "Show more". */
const FIRST = 8;

const RESULTS: Record<string, { label: string; className: string }> = {
  win: { label: "Win", className: "bg-accent/15 text-accent" },
  lose: { label: "Loss", className: "bg-danger/15 text-danger" },
  tie: { label: "Draw", className: "bg-surface-3 text-muted" },
};
const LEAGUE = { label: "League", className: "bg-sky/15 text-sky" };

/** The clan's last wars, newest first, with its record over them. */
export function WarLog({ entries }: { entries: WarLogEntry[] }) {
  const [all, setAll] = useState(false);
  const record = warRecord(entries);
  const shown = all ? entries : entries.slice(0, FIRST);
  const summary = [
    `${record.wins} won`,
    `${record.losses} lost`,
    record.ties ? `${record.ties} drawn` : undefined,
    record.league
      ? `${record.league} league ${record.league === 1 ? "round" : "rounds"}`
      : undefined,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card
      title="War log"
      icon={<ScrollText />}
      tone="sky"
      description={entries.length ? `Last ${entries.length} wars: ${summary}` : undefined}
    >
      {entries.length === 0 ? (
        <p className="text-muted text-sm">No wars yet.</p>
      ) : (
        <ol className="flex flex-col divide-y divide-line">
          {shown.map((war) => (
            <Row key={`${war.endTime}:${war.opponent.tag ?? ""}`} war={war} />
          ))}
        </ol>
      )}
      {entries.length > FIRST && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${entries.length}`}
        </Button>
      )}
    </Card>
  );
}

function Row({ war }: { war: WarLogEntry }) {
  const result = (war.result && RESULTS[war.result]) || LEAGUE;
  const ended = parseApiTime(war.endTime);
  const badge = war.opponent.badgeUrls?.small;
  const opponent = war.opponent.name ?? "Clan War League";
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm first:pt-0 last:pb-0">
      <span
        className={cn(
          "w-16 shrink-0 rounded-full px-2 py-0.5 text-center font-medium text-xs",
          result.className,
        )}
      >
        {result.label}
      </span>
      {badge ? (
        <img src={badge} alt="" className="size-8 shrink-0 object-contain" />
      ) : (
        <Shield aria-hidden className="size-8 shrink-0 text-muted" />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        {war.opponent.tag ? (
          <Link
            to="/clans/$tag"
            params={{ tag: war.opponent.tag.slice(1) }}
            className="truncate font-medium hover:underline"
          >
            {opponent}
          </Link>
        ) : (
          <span className="truncate font-medium">{opponent}</span>
        )}
        <span className="text-muted text-xs">
          {war.teamSize} v {war.teamSize}
          {ended
            ? ` · ${new Date(ended).toLocaleDateString(undefined, { dateStyle: "medium" })}`
            : ""}
        </span>
      </span>
      <span className="flex flex-col items-end tabular-nums">
        <span className="inline-flex items-center gap-1 font-display text-base">
          {war.clan.stars}
          <Star aria-label="stars to" className="size-3.5 fill-gold text-gold" />
          {war.opponent.stars}
        </span>
        <span className="text-muted text-xs">
          {Math.round(war.clan.destructionPercentage)}% ·{" "}
          {Math.round(war.opponent.destructionPercentage)}%
        </span>
      </span>
    </li>
  );
}
