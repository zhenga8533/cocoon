import type { ClanWar, WarAttack, WarClan } from "@cocoon/coc-api";
import { formatDuration, parseApiTime, warAttacks, warOutcome } from "@cocoon/core";
import { Link } from "@tanstack/react-router";
import { Shield, Star, Swords } from "lucide-react";
import { useState } from "react";
import { GameIcon } from "../components/GameIcon";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";

const STATES: Record<string, string> = {
  preparation: "Preparation day",
  inWar: "Battle day",
  warEnded: "War ended",
};

const ENDED = { win: "War won", lose: "War lost", tie: "War drawn" } as const;

/** The clan's war right now: the score, the clock, and both lineups with every attack. */
export function CurrentWar({ war, now = Date.now() }: { war: ClanWar; now?: number }) {
  const { clan, opponent } = war;
  if (!clan || !opponent || !STATES[war.state]) return null;
  const perMember = war.attacksPerMember ?? 2;
  const ours = warAttacks(clan.members, perMember);
  const theirs = warAttacks(opponent.members, perMember);
  const start = parseApiTime(war.startTime);
  const end = parseApiTime(war.endTime);
  const clock =
    war.state === "preparation" && start
      ? `Battle starts in ${formatDuration(Math.max(0, (start - now) / 1000))}`
      : war.state === "inWar" && end
        ? `Ends in ${formatDuration(Math.max(0, (end - now) / 1000))}`
        : end
          ? `Ended ${new Date(end).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`
          : undefined;
  const size = war.teamSize ?? clan.members.length;
  // Nobody has attacked on preparation day, so the lineups leave the attack slots out.
  const attacks = war.state === "preparation" ? 0 : perMember;

  return (
    <Card
      title={war.state === "warEnded" ? ENDED[warOutcome(clan, opponent)] : STATES[war.state]}
      icon={<Swords />}
      tone="danger"
      description={[`${size} v ${size}`, `${perMember} attacks each`, clock]
        .filter(Boolean)
        .join(" · ")}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-xl bg-surface-2/70 p-3 sm:gap-3 sm:p-4">
        <Side clan={clan} />
        <div className="flex flex-col items-center gap-1 text-center">
          <span className="flex items-center gap-2 font-display text-3xl tabular-nums sm:text-4xl">
            {clan.stars}
            <Star aria-label="stars to" className="size-6 fill-gold text-gold" />
            {opponent.stars}
          </span>
          <span className="text-muted text-xs tabular-nums">
            {percent(clan.destructionPercentage)} · {percent(opponent.destructionPercentage)}
          </span>
          {war.state !== "preparation" && (
            <span className="whitespace-nowrap text-muted text-xs tabular-nums">
              {ours.used}/{ours.total} · {theirs.used}/{theirs.total} attacks
            </span>
          )}
        </div>
        <Side clan={opponent} end />
      </div>

      {war.state === "inWar" && ours.remaining.length > 0 && (
        <AttacksLeft remaining={ours.remaining} left={ours.total - ours.used} />
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Lineup title={clan.name ?? "Clan"} side={clan} perMember={attacks} enemy={opponent} />
        <Lineup
          title={opponent.name ?? "Opponent"}
          side={opponent}
          perMember={attacks}
          enemy={clan}
        />
      </div>
    </Card>
  );
}

function Side({ clan, end = false }: { clan: WarClan; end?: boolean }) {
  const badge = clan.badgeUrls?.medium ?? clan.badgeUrls?.small;
  const name = (
    <span className="line-clamp-2 break-words font-display text-sm sm:text-lg">{clan.name}</span>
  );
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col items-center gap-1 text-center sm:flex-row sm:gap-3 sm:text-left",
        end && "sm:flex-row-reverse sm:text-right",
      )}
    >
      {badge ? (
        <img src={badge} alt="" className="size-10 shrink-0 object-contain sm:size-14" />
      ) : (
        <Shield aria-hidden className="size-10 shrink-0 text-muted sm:size-12" />
      )}
      <span className="flex min-w-0 flex-col">
        {clan.tag ? (
          <Link
            to="/clans/$tag"
            params={{ tag: clan.tag.slice(1) }}
            className="min-w-0 hover:underline"
          >
            {name}
          </Link>
        ) : (
          name
        )}
        {clan.clanLevel !== undefined && (
          <span className="text-muted text-xs">Level {clan.clanLevel}</span>
        )}
      </span>
    </div>
  );
}

const NAMES = 12;

/** Who still has attacks to make; a big war's list stays short until asked for in full. */
function AttacksLeft({
  remaining,
  left,
}: {
  remaining: readonly { tag: string; name: string; left: number }[];
  left: number;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? remaining : remaining.slice(0, NAMES);
  const hidden = remaining.length - shown.length;
  return (
    <p className="text-sm">
      <span className="text-muted">
        {remaining.length > NAMES ? `Attacks left (${left}): ` : "Attacks left: "}
      </span>
      {shown.map((m) => `${m.name}${m.left > 1 ? ` ×${m.left}` : ""}`).join(", ")}
      {remaining.length > NAMES && (
        <>
          {hidden > 0 ? " " : " · "}
          <button
            type="button"
            className="text-accent hover:underline"
            onClick={() => setAll(!all)}
          >
            {hidden > 0 ? `and ${hidden} more` : "show fewer"}
          </button>
        </>
      )}
    </p>
  );
}

/** One side's members in map order, each with the attacks they've made. */
function Lineup({
  title,
  side,
  perMember,
  enemy,
}: {
  title: string;
  side: WarClan;
  perMember: number;
  enemy: WarClan;
}) {
  const positionOf = new Map(enemy.members.map((m) => [m.tag, m.mapPosition]));
  const members = side.members.toSorted((a, b) => a.mapPosition - b.mapPosition);
  // Each member's attacks, in order: first, second.
  const slots = Array.from({ length: perMember }, (_, i) => `attack-${i + 1}`);
  return (
    <section aria-label={`${title} lineup`} className="flex min-w-0 flex-col gap-1">
      <h3 className="font-display text-lg">{title}</h3>
      <ol className="flex flex-col divide-y divide-line text-sm">
        {members.map((m) => (
          <li key={m.tag} className="flex items-center gap-2 py-1.5">
            <span className="w-6 shrink-0 text-right text-muted tabular-nums">
              {m.mapPosition}.
            </span>
            <GameIcon
              artKey="town-hall"
              level={m.townhallLevel}
              alt={`Town Hall ${m.townhallLevel}`}
              className="size-7"
              fallback={
                <span className="w-7 shrink-0 text-muted text-xs">TH{m.townhallLevel}</span>
              }
            />
            <span className="min-w-0 flex-1 truncate">{m.name}</span>
            {slots.length > 0 && (
              <span className="flex shrink-0 gap-2">
                {slots.map((slot, i) => (
                  <AttackSlot key={slot} attack={m.attacks[i]} target={positionOf} />
                ))}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** One attack: its stars, damage and the target's place on the map; or an unused attack. */
function AttackSlot({
  attack,
  target,
}: {
  attack: WarAttack | undefined;
  target: Map<string, number>;
}) {
  if (!attack) {
    return (
      <span className="inline-flex w-16 items-center justify-center rounded-md border border-line border-dashed text-muted text-xs">
        <span className="sr-only">Attack unused</span>
        <span aria-hidden>—</span>
      </span>
    );
  }
  const position = target.get(attack.defenderTag);
  return (
    <span
      title={`${attack.stars} stars, ${percent(attack.destructionPercentage)}${position ? ` on number ${position}` : ""}`}
      className="inline-flex w-16 flex-col items-center leading-tight"
    >
      <Stars count={attack.stars} />
      <span className="text-muted text-xs tabular-nums">
        {Math.round(attack.destructionPercentage)}%{position ? ` #${position}` : ""}
      </span>
    </span>
  );
}

export function Stars({ count, className }: { count: number; className?: string }) {
  return (
    <span className={cn("inline-flex", className)}>
      <span className="sr-only">{count} stars</span>
      {[0, 1, 2].map((i) => (
        <Star
          key={i}
          aria-hidden
          className={cn("size-3.5", i < count ? "fill-gold text-gold" : "text-line")}
        />
      ))}
    </span>
  );
}

const percent = (value: number) => `${value.toFixed(value % 1 ? 1 : 0)}%`;
