import type { UnitGroup, UnitProgress, VillageProgress } from "@cocoon/core";
import { Star, Swords } from "lucide-react";
import { useState } from "react";
import { GameIcon } from "../components/GameIcon";
import { formatPercent } from "../format";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { Meter } from "../ui/Meter";
import { Tabs } from "../ui/Tabs";

const VILLAGE_LABELS = { home: "Home village", builderBase: "Builder Base" } as const;
const HALL_LABELS = { home: "Town Hall", builderBase: "Builder Hall" } as const;

/** Every troop, spell, hero, pet and piece of equipment, against what the player's hall allows. */
export function ArmyProgress({ villages }: { villages: VillageProgress[] }) {
  const [tab, setTab] = useState<VillageProgress["village"]>("home");
  const village = villages.find((v) => v.village === tab) ?? villages[0];
  if (!village) return null;

  return (
    <Card
      title="Army and heroes"
      icon={<Swords />}
      tone="elixir"
      description="Levels against the max for the player's hall. Buildings aren't in the public profile: import a village export to plan those."
    >
      {villages.length > 1 ? (
        <Tabs
          value={village.village}
          onValueChange={setTab}
          label="Village"
          tabs={villages.map((v) => ({ value: v.village, label: VILLAGE_LABELS[v.village] }))}
        >
          <VillageUnits village={village} />
        </Tabs>
      ) : (
        <div className="flex flex-col gap-6">
          <VillageUnits village={village} />
        </div>
      )}
    </Card>
  );
}

function VillageUnits({ village }: { village: VillageProgress }) {
  return (
    <>
      <Meter
        label={`${HALL_LABELS[village.village]} ${village.hallLevel}`}
        value={village.total ? village.done / village.total : 1}
      />
      {village.activeSuperTroops.length > 0 && (
        <p className="text-sm">
          <span className="text-muted">Boosted now:</span> {village.activeSuperTroops.join(", ")}
        </p>
      )}
      <UnitGroups groups={village.groups} />
    </>
  );
}

/** Units by group (troops, spells, heroes…), each at its level against its max. */
export function UnitGroups({ groups }: { groups: readonly UnitGroup[] }) {
  return groups.map((group) => (
    <section key={group.title} aria-label={group.title} className="flex flex-col gap-2">
      <h3 className="flex items-baseline justify-between gap-2">
        <span className="font-medium text-sm">{group.title}</span>
        <span className="text-muted text-xs tabular-nums">
          {group.done >= group.total ? "All maxed" : formatPercent(group.done / group.total)}
        </span>
      </h3>
      <ul
        className={cn(
          "grid gap-2",
          group.title === "Heroes"
            ? "sm:grid-cols-2"
            : "grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))]",
        )}
      >
        {group.units.map((unit) =>
          group.title === "Heroes" ? (
            <HeroRow key={unit.name} unit={unit} />
          ) : (
            <UnitTile key={unit.name} unit={unit} />
          ),
        )}
      </ul>
    </section>
  ));
}

function UnitTile({ unit }: { unit: UnitProgress }) {
  const maxed = unit.level >= unit.maxLevel;
  return (
    <li
      title={`${unit.name}: level ${unit.level} of ${unit.maxLevel}`}
      className={cn(
        "relative flex flex-col items-center gap-1 rounded-xl border bg-surface-2/80 px-1 pt-2 pb-1.5",
        maxed ? "border-gold/70" : "border-line",
      )}
    >
      <UnitIcon unit={unit} className="size-11" />
      <span className="w-full truncate text-center text-[11px] text-muted leading-tight">
        {unit.name}
      </span>
      <LevelBadge unit={unit} className="-top-1.5 -right-1.5 absolute" />
    </li>
  );
}

function HeroRow({ unit }: { unit: UnitProgress }) {
  const share = unit.maxLevel ? unit.level / unit.maxLevel : 1;
  return (
    <li className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/80 p-2.5">
      <UnitIcon unit={unit} className="size-12" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="truncate font-medium">{unit.name}</span>
          <LevelBadge unit={unit} />
        </div>
        <span className="h-2 overflow-hidden rounded-full bg-surface-3">
          <span
            className={cn(
              "block h-full rounded-full",
              share >= 1 ? "bg-gold" : "bg-linear-to-b from-accent-hi to-accent",
            )}
            style={{ width: `${Math.min(1, share) * 100}%` }}
          />
        </span>
        {unit.equipment && (
          <ul aria-label={`${unit.name}'s equipment`} className="flex gap-1.5">
            {unit.equipment.map((gear) => (
              <li
                key={gear.name}
                title={`${gear.name}: level ${gear.level} of ${gear.maxLevel}`}
                className="flex items-center gap-1 rounded-md bg-surface-3 py-0.5 pr-1.5 pl-0.5 text-xs tabular-nums"
              >
                <UnitIcon unit={gear} className="size-5" />
                <span className="sr-only">{gear.name} level</span>
                {gear.level}
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

function UnitIcon({ unit, className }: { unit: UnitProgress; className: string }) {
  const fallback = (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-lg bg-surface-3 font-display text-muted",
        className,
      )}
    >
      {unit.name.charAt(0)}
    </span>
  );
  const artKey = unit.artKey ?? unit.item?.key;
  return artKey ? (
    <GameIcon artKey={artKey} level={unit.level} className={className} fallback={fallback} />
  ) : (
    fallback
  );
}

function LevelBadge({ unit, className }: { unit: UnitProgress; className?: string }) {
  const maxed = unit.level >= unit.maxLevel;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md px-1.5 py-px font-display text-xs tabular-nums shadow-card",
        maxed ? "bg-linear-to-b from-gold-hi to-gold text-gold-fg" : "bg-surface text-fg",
        className,
      )}
    >
      {maxed && <Star aria-hidden className="size-2.5 fill-current" />}
      <span className="sr-only">Level </span>
      {unit.level}
      {!maxed && <span className="text-muted">/{unit.maxLevel}</span>}
    </span>
  );
}
