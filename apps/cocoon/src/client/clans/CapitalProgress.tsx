import type { Clan } from "@cocoon/coc-api";
import { capitalProgress, type DistrictProgress } from "@cocoon/core";
import { Landmark, Lock } from "lucide-react";
import { useMemo } from "react";
import { useGameData } from "../gameData";
import { UnitGroups } from "../players/ArmyProgress";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { Meter } from "../ui/Meter";
import { Skeleton } from "../ui/Skeleton";

/**
 * The clan's capital: each district's hall, and the troops and spells those halls open, shown like
 * a player's army. The clan API gives hall levels but not the Barracks' and Spell Factories' own,
 * so troops and spells are at the highest level the halls allow.
 */
export function CapitalProgress({ clan }: { clan: Clan }) {
  const gameData = useGameData();
  const districts = clan.clanCapital?.districts ?? [];
  const capital = gameData.data?.capital;
  const progress = useMemo(
    () => (capital ? capitalProgress(capital, districts) : null),
    [capital, districts],
  );
  if (gameData.isPending) return <Skeleton className="h-72 rounded-2xl" />;
  if (!progress || districts.length === 0) return null;

  return (
    <Card
      title="Clan Capital"
      icon={<Landmark />}
      tone="gold"
      description="Troops and spells at the highest level each district's hall allows. The game doesn't share the clan's Barracks levels, so a few may still be lower."
    >
      <Meter
        label="Districts"
        value={progress.hallsTotal ? progress.hallsDone / progress.hallsTotal : 1}
      />
      <ul aria-label="Districts" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {progress.districts.map((entry) => (
          <DistrictRow key={entry.district.id} entry={entry} />
        ))}
      </ul>
      <UnitGroups groups={progress.groups} />
    </Card>
  );
}

function DistrictRow({ entry }: { entry: DistrictProgress }) {
  const { district, hallLevel } = entry;
  const hall = district.hall === "capitalHall" ? "Capital Hall" : "District Hall";
  const share = hallLevel / district.maxHallLevel;
  const maxed = share >= 1;
  return (
    <li
      className={cn(
        "flex flex-col gap-1.5 rounded-xl border bg-surface-2/80 px-3 py-2",
        maxed ? "border-gold/70" : "border-line",
      )}
    >
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="truncate font-medium">{district.name}</span>
        {hallLevel > 0 ? (
          <span className="shrink-0 text-muted text-xs tabular-nums">
            {hall} {hallLevel}
            {!maxed && `/${district.maxHallLevel}`}
          </span>
        ) : (
          <span
            title={`Opens at Capital Hall ${district.unlockedAt}`}
            className="flex shrink-0 items-center gap-1 text-muted text-xs"
          >
            <Lock aria-hidden className="size-3" />
            Capital Hall {district.unlockedAt}
          </span>
        )}
      </div>
      <span className="h-1.5 overflow-hidden rounded-full bg-surface-3">
        <span
          className={cn(
            "block h-full rounded-full",
            maxed ? "bg-gold" : "bg-linear-to-b from-accent-hi to-accent",
          )}
          style={{ width: `${Math.min(1, share) * 100}%` }}
        />
      </span>
    </li>
  );
}
