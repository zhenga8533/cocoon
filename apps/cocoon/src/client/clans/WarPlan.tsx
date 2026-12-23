import type { WarClan } from "@cocoon/coc-api";
import { type PlannedAttack, planNextAttacks } from "@cocoon/core";
import { Check, Copy, Crosshair } from "lucide-react";
import { useState } from "react";
import { PlayerLink } from "../components/TagLink";
import { Button } from "../ui/Button";
import { Disclosure } from "../ui/Disclosure";
import { InfoTip } from "../ui/InfoTip";
import { NameList } from "./NameList";

/** How an expected number of stars reads: a rough band, as the guess is rough. */
export function starsBand(expected: number): string {
  if (expected >= 2.9) return "3★ likely";
  if (expected >= 2.4) return "2–3★";
  if (expected >= 1.6) return "about 2★";
  return "1–2★";
}

/**
 * A suggested next target for everyone on our side with an attack left, from Town Hall levels and
 * the stars already won on each base. Folded away until asked for; the plan copies as text for the
 * clan chat.
 */
export function WarPlan({
  clan,
  opponent,
  attacksPerMember,
}: {
  clan: WarClan;
  opponent: WarClan;
  attacksPerMember: number;
}) {
  const [copied, setCopied] = useState(false);
  const plan = planNextAttacks({
    attackers: clan.members,
    bases: opponent.members.map((m) => ({ ...m, stars: m.bestOpponentAttack?.stars ?? 0 })),
    attacksPerMember,
  });
  if (plan.attacks.length === 0 && plan.free.length === 0) return null;
  const gain = Math.round(plan.attacks.reduce((sum, a) => sum + a.gain, 0));

  const copy = async () => {
    await navigator.clipboard?.writeText(planText(plan.attacks, plan.free));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Disclosure
      level={3}
      title="Next attacks"
      icon={<Crosshair />}
      summary={
        plan.attacks.length > 0
          ? `${plan.attacks.length} suggested · about ${gain} stars to gain`
          : "Nothing left to gain"
      }
      className="bg-surface-2/50 shadow-none backdrop-blur-none"
    >
      <div className="flex flex-col gap-3">
        <p className="text-muted text-xs">
          A starting point: it doesn't know heroes or armies, so adjust it to your clan.{" "}
          <InfoTip label="About the suggested attacks">
            Worked out from Town Hall levels and the stars already won: one attacker per base, for
            the most new stars in total, mirrors when it's a tie.
          </InfoTip>
        </p>
        {plan.attacks.length > 0 && (
          <ol aria-label="Suggested attacks" className="flex flex-col divide-y divide-line text-sm">
            {plan.attacks.map((attack) => (
              <li
                key={attack.attacker.tag}
                className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-2 py-1.5 sm:grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)_auto]"
              >
                <span className="text-right text-muted tabular-nums">
                  {attack.attacker.mapPosition}.
                </span>
                <span className="min-w-0 truncate">
                  <PlayerLink tag={attack.attacker.tag}>{attack.attacker.name}</PlayerLink>
                  <span className="text-muted text-xs"> TH{attack.attacker.townhallLevel}</span>
                </span>
                <span className="col-start-2 min-w-0 truncate text-muted sm:col-start-auto">
                  <span aria-hidden>→ </span>
                  <span className="sr-only">attacks </span>
                  <span className="text-fg tabular-nums">#{attack.target.mapPosition}</span>{" "}
                  {attack.target.name}
                  <span className="text-xs"> TH{attack.target.townhallLevel}</span>
                  {attack.target.stars > 0 && (
                    <span className="text-xs"> (has {attack.target.stars}★)</span>
                  )}
                </span>
                <span className="col-start-3 row-span-2 row-start-1 whitespace-nowrap text-right text-xs sm:col-start-auto sm:row-span-1 sm:row-start-auto">
                  {starsBand(attack.expected)}
                </span>
              </li>
            ))}
          </ol>
        )}
        {plan.free.length > 0 && (
          <NameList
            label="Free for clean-up"
            items={plan.free.map((m) => ({
              key: m.tag,
              name: <PlayerLink tag={m.tag}>{m.name}</PlayerLink>,
            }))}
          />
        )}
        {plan.attacks.length > 0 && (
          <div>
            <Button variant="secondary" size="sm" onClick={copy}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Copied" : "Copy plan"}
            </Button>
          </div>
        )}
      </div>
    </Disclosure>
  );
}

/** The plan as plain lines for a chat message. */
export function planText(
  attacks: readonly PlannedAttack[],
  free: readonly { name: string }[],
): string {
  const lines = attacks.map(
    (a) => `${a.attacker.mapPosition}. ${a.attacker.name} → #${a.target.mapPosition}`,
  );
  if (free.length > 0) lines.push(`Clean-up: ${free.map((m) => m.name).join(", ")}`);
  return ["Next attacks", ...lines].join("\n");
}
