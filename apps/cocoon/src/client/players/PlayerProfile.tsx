import type { Player } from "@cocoon/coc-api";
import { Star } from "lucide-react";
import type { ReactNode } from "react";
import { GameIcon } from "../components/GameIcon";
import { ClanLink } from "../components/TagLink";
import { formatAmount, ROLE_LABELS } from "../format";
import { cn } from "../ui/cn";

/** Who the player is: Town Hall, name, level, clan and league, then their numbers. */
export function PlayerProfile({ player }: { player: Player }) {
  const league = player.leagueTier ?? player.league;
  const stars = player.achievements.reduce((sum, a) => sum + a.stars, 0);
  const stats: { label: string; value: number; note?: string }[] = [];
  const stat = (label: string, value: number | undefined, note?: string) => {
    if (value !== undefined) stats.push({ label, value, ...(note ? { note } : {}) });
  };
  stat("Trophies", player.trophies, `best ${formatAmount(player.bestTrophies)}`);
  stat("War stars", player.warStars);
  stat("Attacks won", player.attackWins, "this season");
  stat("Defenses won", player.defenseWins, "this season");
  stat(
    "Troops donated",
    player.donations,
    `received ${formatAmount(player.donationsReceived ?? 0)}`,
  );
  stat("Capital Gold given", player.clanCapitalContributions);
  if (player.achievements.length) {
    stat("Achievement stars", stars, `of ${formatAmount(player.achievements.length * 3)}`);
  }
  if (player.builderHallLevel) {
    stat(
      "Builder Base trophies",
      player.builderBaseTrophies,
      `Builder Hall ${player.builderHallLevel}`,
    );
  }

  return (
    <section
      aria-label="Profile"
      className="flex flex-col gap-5 rounded-2xl border border-line bg-surface/85 bg-linear-to-br from-gold/14 to-transparent p-5 shadow-card backdrop-blur-sm"
    >
      <div className="flex flex-wrap items-center gap-4">
        <GameIcon
          artKey="town-hall"
          level={player.townHallLevel}
          alt={`Town Hall ${player.townHallLevel}`}
          className="size-20"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 wrap-anywhere text-3xl text-game sm:text-4xl">
              {player.name}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-linear-to-b from-sky/90 to-sky px-2 py-0.5 font-display text-sm text-white shadow-card">
              <Star aria-hidden className="size-3.5 fill-current" />
              <span className="sr-only">Experience level </span>
              {player.expLevel}
            </span>
          </h2>
          <p className="text-muted text-sm">
            {player.tag} · Town Hall {player.townHallLevel}
            {player.townHallWeaponLevel ? ` (weapon ${player.townHallWeaponLevel})` : ""}
            {player.warPreference && <> · {player.warPreference === "in" ? "In" : "Out of"} war</>}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {player.clan && (
              <ClanLink
                tag={player.clan.tag}
                underline={false}
                className={cn(chip, "transition-colors hover:border-gold/60 hover:bg-surface-2")}
              >
                {player.clan.badgeUrls?.small && (
                  <img src={player.clan.badgeUrls.small} alt="" className="size-5" />
                )}
                <span className="underline decoration-line underline-offset-4">
                  {player.clan.name}
                </span>
                {player.role && (
                  <span className="text-muted">{ROLE_LABELS[player.role] ?? player.role}</span>
                )}
              </ClanLink>
            )}
            {league && (
              <Chip>
                {(league.iconUrls?.small ?? league.iconUrls?.tiny) && (
                  <img
                    src={league.iconUrls?.small ?? league.iconUrls?.tiny}
                    alt=""
                    className="size-5"
                  />
                )}
                {league.name}
              </Chip>
            )}
            {player.labels.map((label) => (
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

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map(({ label, value, note }) => (
          <div key={label} className="flex flex-col rounded-xl bg-surface-2/80 px-3 py-2">
            <dt className="text-muted text-xs">{label}</dt>
            <dd className="font-display text-2xl tabular-nums">{formatAmount(value)}</dd>
            {note && <dd className="text-muted text-xs">{note}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

const chip =
  "inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 py-0.5 pr-2.5 pl-1.5";

function Chip({ children }: { children: ReactNode }) {
  return <span className={chip}>{children}</span>;
}
