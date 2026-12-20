import type { Clan } from "@cocoon/coc-api";
import { clanTotals } from "@cocoon/core";
import { Shield } from "lucide-react";
import type { ReactNode } from "react";
import { formatAmount } from "../format";

/** The most members a clan can have. */
export const CLAN_SIZE = 50;

const TYPES: Record<string, string> = {
  open: "Anyone can join",
  inviteOnly: "Invite only",
  closed: "Closed",
};

const WAR_FREQUENCY: Record<string, string> = {
  always: "Always at war",
  moreThanOncePerWeek: "Wars twice a week",
  oncePerWeek: "Wars once a week",
  lessThanOncePerWeek: "Wars now and then",
  never: "Never at war",
};

interface Stat {
  label: string;
  value: ReactNode;
  note?: string | undefined;
}

/** Who the clan is: badge, name, level and leagues, then its numbers. */
export function ClanProfile({ clan }: { clan: Clan }) {
  const totals = clanTotals(clan.memberList);
  const stats: Stat[] = [
    { label: "Members", value: `${clan.members}/${CLAN_SIZE}`, note: averageNote(totals) },
  ];
  const stat = (label: string, value: number | undefined, note?: string) => {
    if (value !== undefined) stats.push({ label, value: formatAmount(value), note });
  };
  stat(
    "Clan points",
    clan.clanPoints,
    clan.requiredTrophies ? `joins at ${formatAmount(clan.requiredTrophies)} trophies` : undefined,
  );
  stat("War wins", clan.warWins, warRecord(clan));
  stat(
    "Win streak",
    clan.warWinStreak,
    clan.warFrequency ? WAR_FREQUENCY[clan.warFrequency] : undefined,
  );
  stat("Troops donated", totals.donations, `received ${formatAmount(totals.donationsReceived)}`);
  stat(
    "Capital points",
    clan.clanCapitalPoints,
    clan.clanCapital?.capitalHallLevel
      ? `Capital Hall ${clan.clanCapital.capitalHallLevel}`
      : undefined,
  );
  stat(
    "Builder Base points",
    clan.clanBuilderBasePoints,
    clan.requiredBuilderBaseTrophies
      ? `joins at ${formatAmount(clan.requiredBuilderBaseTrophies)} trophies`
      : undefined,
  );

  const facts = [
    clan.tag,
    clan.type ? TYPES[clan.type] : undefined,
    clan.location?.name,
    clan.chatLanguage?.name,
    clan.requiredTownhallLevel ? `Town Hall ${clan.requiredTownhallLevel}+` : undefined,
  ].filter(Boolean);

  return (
    <section
      aria-label="Clan"
      className="flex flex-col gap-5 rounded-2xl border border-line bg-surface/85 bg-linear-to-br from-sky/12 to-transparent p-5 shadow-card backdrop-blur-sm"
    >
      <div className="flex flex-wrap items-center gap-4">
        {clan.badgeUrls?.medium ? (
          <img
            src={clan.badgeUrls.medium}
            alt=""
            className="size-20 shrink-0 object-contain drop-shadow-[0_2px_1px_rgb(0_0_0/0.3)]"
          />
        ) : (
          <Shield aria-hidden className="size-20 shrink-0 text-muted" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="break-words text-4xl text-game">{clan.name}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-linear-to-b from-sky/90 to-sky px-2 py-0.5 font-display text-sm text-white shadow-card">
              <Shield aria-hidden className="size-3.5 fill-current" />
              <span className="sr-only">Clan level </span>
              {clan.clanLevel}
            </span>
          </h2>
          <p className="text-muted text-sm">{facts.join(" · ")}</p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {clan.warLeague && clan.warLeague.name !== "Unranked" && (
              <Chip>
                <span className="text-muted">War</span> {clan.warLeague.name}
              </Chip>
            )}
            {clan.capitalLeague && clan.capitalLeague.name !== "Unranked" && (
              <Chip>
                <span className="text-muted">Capital</span> {clan.capitalLeague.name}
              </Chip>
            )}
            {clan.isFamilyFriendly && <Chip>Family friendly</Chip>}
            {clan.labels.map((label) => (
              <img
                key={label.id}
                src={label.iconUrls.small}
                alt={label.name}
                title={label.name}
                className="size-6"
              />
            ))}
          </div>
        </div>
      </div>

      {clan.description && (
        <p className="whitespace-pre-line break-words text-sm">{clan.description}</p>
      )}

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map(({ label, value, note }) => (
          <div key={label} className="flex flex-col rounded-xl bg-surface-2/80 px-3 py-2">
            <dt className="text-muted text-xs">{label}</dt>
            <dd className="font-display text-2xl tabular-nums">{value}</dd>
            {note && <dd className="text-muted text-xs">{note}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

function averageNote({ averageTownHall }: { averageTownHall: number | undefined }) {
  return averageTownHall ? `average Town Hall ${averageTownHall.toFixed(1)}` : undefined;
}

/** Draws and losses, when the war log is public: the API leaves them out otherwise. */
function warRecord(clan: Clan) {
  if (clan.warLosses === undefined)
    return clan.isWarLogPublic === false ? "war log private" : undefined;
  return `${formatAmount(clan.warTies ?? 0)} drawn · ${formatAmount(clan.warLosses)} lost`;
}

function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 px-2.5 py-0.5">
      {children}
    </span>
  );
}
