import { Meter } from "@base-ui/react/meter";
import {
  ARMY_GROUPS,
  type ArmyGroup,
  type ArmyRoom,
  type ArmySlot,
  armyCapacity,
  armyHousing,
  armyLink,
  armyUnits,
  formatArmyCode,
  housingAt,
  isSpellGroup,
  maxLevelAt,
  parseArmyCode,
  SEASONAL_GROUPS,
  superTroopKinds,
} from "@cocoon/core";
import type { GameDataBundle, Upgradable } from "@cocoon/game-data";
import { CalendarDays, Check, Copy, ExternalLink, Plus, Swords, Trash2, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { GameIcon } from "../components/GameIcon";
import { Button, buttonVariants } from "../ui/Button";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { Disclosure } from "../ui/Disclosure";
import { NumberInput } from "../ui/NumberInput";
import { Tabs } from "../ui/Tabs";
import { TileName } from "../ui/TileName";
import { TownHallSelect } from "./TownHallSelect";

type Pool = "army" | "clanCastle";

const GROUP_LABELS: Record<ArmyGroup, string> = {
  elixirTroops: "Elixir troops",
  darkTroops: "Dark troops",
  superTroops: "Super troops",
  squads: "Squads",
  siegeMachines: "Siege machines",
  elixirSpells: "Spells",
  darkSpells: "Dark spells",
  seasonalTroops: "Seasonal troops",
  seasonalSpells: "Seasonal spells",
};

const ROOM_LABELS: Record<keyof ArmyRoom, string> = {
  troops: "Troops",
  spells: "Spells",
  siegeMachines: "Siege machines",
};

interface Unit {
  item: Upgradable;
  group: ArmyGroup;
  housingSpace: number;
}

/**
 * Builds an army and Clan Castle against what a Town Hall can hold. The army lives in the URL, in
 * the game's army link format, so a link to the page shares it.
 */
export function ArmyBuilder({
  bundle,
  townHall,
  maxTownHall,
  onTownHallChange,
  army,
  clanCastle,
  onChange,
}: {
  bundle: GameDataBundle;
  townHall: number;
  maxTownHall: number;
  onTownHallChange: (level: number) => void;
  /** Army code of the army. */
  army: string;
  /** Army code of the Clan Castle. */
  clanCastle: string;
  onChange: (codes: { army: string; clanCastle: string }) => void;
}) {
  const [pool, setPool] = useState<Pool>("army");
  const [copied, setCopied] = useState(false);

  const groups = useMemo(() => armyUnits(bundle), [bundle]);
  const units = useMemo(() => {
    const map = new Map<number, Unit>();
    for (const [group, items] of groups) {
      for (const item of items)
        map.set(item.id, { item, group, housingSpace: housingAt(item, townHall) });
    }
    return map;
  }, [groups, townHall]);
  const capacity = useMemo(() => armyCapacity(bundle, townHall), [bundle, townHall]);

  /** Whether a pool takes a unit: some, such as squads, can't be donated to a Clan Castle. */
  const canJoin = (id: number, to: Pool) =>
    to === "army" || units.get(id)?.item.donatable !== false;

  const slots: Record<Pool, ArmySlot[]> = {
    army: known(parseArmyCode(army), units),
    clanCastle: known(parseArmyCode(clanCastle), units).filter(({ id }) =>
      canJoin(id, "clanCastle"),
    ),
  };
  const used: Record<Pool, ArmyRoom> = {
    army: armyHousing(slots.army, units),
    clanCastle: armyHousing(slots.clanCastle, units),
  };
  const room = capacity[pool];
  /** How many kinds of super troop the army can hold: the game boosts only a few at once. */
  const maxSupers = bundle.superTroopBoosts?.maxActive ?? 2;
  const supers = superTroopKinds(slots.army, units);

  const update = (next: ArmySlot[]) => {
    const codes = { army, clanCastle, [pool]: formatArmyCode(next) };
    onChange(codes);
  };
  const setCount = (id: number, count: number) => {
    const current = slots[pool];
    const next = current.some((slot) => slot.id === id)
      ? current.map((slot) => (slot.id === id ? { id, count } : slot))
      : [...current, { id, count }];
    update(next.filter((slot) => slot.count > 0));
  };

  /** The room `unit` takes from its pool's matching capacity. */
  // Each unit's badges describe its button to screen readers.
  const countId = useId();
  const housingId = useId();
  const roomFor = (unit: Unit): keyof ArmyRoom =>
    unit.group === "siegeMachines"
      ? "siegeMachines"
      : isSpellGroup(unit.group)
        ? "spells"
        : "troops";
  const cost = (unit: Unit) => (unit.group === "siegeMachines" ? 1 : unit.housingSpace);
  const fits = (unit: Unit) => {
    const kind = roomFor(unit);
    return used[pool][kind] + cost(unit) <= room[kind];
  };

  const renderGroup = (group: ArmyGroup) => {
    const available = (groups.get(group) ?? []).filter(
      (item) => maxLevelAt(item, townHall) > 0 && canJoin(item.id, pool),
    );
    if (!available.length) return null;
    return (
      <section key={group} aria-label={GROUP_LABELS[group]} className="flex flex-col gap-2">
        <h3 className="font-medium text-sm">
          {GROUP_LABELS[group]}
          {group === "superTroops" && (
            <span className="ml-2 font-normal text-muted text-xs">
              {pool === "army"
                ? `Boost up to ${maxSupers} at once (${supers.length} of ${maxSupers})`
                : "From clanmates' boosts"}
            </span>
          )}
        </h3>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-2">
          {available.map((item) => {
            const unit = units.get(item.id) as Unit;
            const roomy = fits(unit);
            const count = slots[pool].find((s) => s.id === item.id)?.count ?? 0;
            const unboosted =
              pool === "army" &&
              group === "superTroops" &&
              count === 0 &&
              supers.length >= maxSupers;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={!roomy || unboosted}
                  onClick={() => setCount(item.id, count + 1)}
                  aria-label={`Add ${item.name}`}
                  // When it can't be added, the title says why instead.
                  aria-describedby={
                    roomy && !unboosted
                      ? `${countId}-${item.id} ${housingId}-${item.id}`
                      : undefined
                  }
                  title={
                    unboosted
                      ? `Only ${maxSupers} super troops can be boosted at once`
                      : roomy
                        ? `Add ${item.name}`
                        : `No room for ${item.name}`
                  }
                  className={cn(
                    "relative flex h-full w-full flex-col items-center gap-1 rounded-xl border bg-surface-2/80 px-0.5 pt-2 pb-1.5 transition-colors hover:border-accent hover:bg-surface-3 disabled:opacity-40 disabled:hover:bg-surface-2/80",
                    count > 0
                      ? "border-accent disabled:hover:border-accent"
                      : "border-line disabled:hover:border-line",
                  )}
                >
                  {count > 0 && (
                    <span
                      id={`${countId}-${item.id}`}
                      className="-top-1.5 -left-1.5 absolute rounded-md bg-linear-to-b from-accent-hi to-accent px-1.5 py-px font-display text-accent-fg text-xs tabular-nums shadow-card"
                    >
                      <span className="sr-only">
                        In your {pool === "army" ? "army" : "Clan Castle"}:{" "}
                      </span>
                      ×{count}
                    </span>
                  )}
                  <UnitIcon item={item} level={maxLevelAt(item, townHall)} className="size-11" />
                  <TileName>{item.name}</TileName>
                  {unit.group !== "siegeMachines" && (
                    <span
                      id={`${housingId}-${item.id}`}
                      className="-top-1.5 -right-1.5 absolute rounded-md bg-surface px-1.5 py-px font-display text-xs tabular-nums shadow-card"
                    >
                      <span className="sr-only">Housing space </span>
                      {unit.housingSpace}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );
  };
  const seasonalCount = SEASONAL_GROUPS.flatMap((group) => groups.get(group) ?? []).filter(
    (item) => maxLevelAt(item, townHall) > 0,
  ).length;
  const seasonalInUse = [...slots.army, ...slots.clanCastle].some((slot) => {
    const group = units.get(slot.id)?.group;
    return group !== undefined && SEASONAL_GROUPS.includes(group);
  });

  const copyLink = async () => {
    await navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const rooms = (Object.keys(ROOM_LABELS) as (keyof ArmyRoom)[]).filter((kind) => room[kind] > 0);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <Card
        title="Troops and spells"
        icon={<Plus />}
        description={`Tap to add to your ${pool === "army" ? "army" : "Clan Castle"}.`}
      >
        {ARMY_GROUPS.filter((group) => !SEASONAL_GROUPS.includes(group)).map(renderGroup)}
        {seasonalCount > 0 && (
          <Disclosure
            plain
            // Open when the army already holds some, as a shared link may.
            defaultOpen={seasonalInUse}
            title={`Seasonal (${seasonalCount})`}
            summary="Only while the game runs their event"
            icon={<CalendarDays />}
          >
            <div className="flex flex-col gap-4">{SEASONAL_GROUPS.map(renderGroup)}</div>
          </Disclosure>
        )}
      </Card>

      <Card
        title={pool === "army" ? "Your army" : "Clan Castle"}
        icon={<Swords />}
        tone="elixir"
        // On phones the army comes first, above the long list of troops.
        className="max-lg:order-first lg:sticky lg:top-20"
      >
        <TownHallSelect value={townHall} max={maxTownHall} onValueChange={onTownHallChange} />
        <Tabs
          label="Building"
          value={pool}
          onValueChange={setPool}
          tabs={[
            { value: "army", label: "Army" },
            { value: "clanCastle", label: "Clan Castle" },
          ]}
        >
          {rooms.length === 0 ? (
            <p className="text-muted text-sm">
              Town Hall {townHall} has no {pool === "army" ? "army camps" : "Clan Castle"} yet.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {rooms.map((kind) => (
                <RoomBar
                  key={kind}
                  label={ROOM_LABELS[kind]}
                  used={used[pool][kind]}
                  capacity={room[kind]}
                />
              ))}
            </div>
          )}
          {pool === "army" && supers.length > maxSupers && (
            <p className="font-medium text-danger text-sm">
              {supers.length} super troops: only {maxSupers} can be boosted at once.
            </p>
          )}
          {slots[pool].length === 0 ? (
            <p className="text-muted text-sm">Nothing added yet.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {slots[pool].map((slot) => {
                const unit = units.get(slot.id) as Unit;
                return (
                  <li
                    key={slot.id}
                    className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 py-1 pr-1 pl-1.5"
                  >
                    <UnitIcon
                      item={unit.item}
                      level={maxLevelAt(unit.item, townHall)}
                      className="size-8"
                    />
                    <span className="mr-auto flex min-w-0 flex-col leading-tight">
                      <span className="truncate text-sm">{unit.item.name}</span>
                      <span className="text-muted text-xs tabular-nums">
                        {unit.group === "siegeMachines"
                          ? "Siege machine"
                          : `${unit.housingSpace * slot.count} housing`}
                      </span>
                    </span>
                    <NumberInput
                      aria-label={`${unit.item.name} count`}
                      value={slot.count}
                      onValueChange={(n) => setCount(slot.id, n)}
                      max={999}
                      steppers={false}
                      className="w-16"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${unit.item.name}`}
                      onClick={() => setCount(slot.id, 0)}
                    >
                      <X aria-hidden />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Tabs>
        <div className="flex flex-wrap gap-2 border-line border-t pt-4">
          {slots.army.length > 0 && (
            <a
              href={armyLink(slots.army)}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ size: "sm" })}
            >
              <ExternalLink aria-hidden />
              Open army in game
            </a>
          )}
          <Button variant="secondary" size="sm" onClick={copyLink}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? "Copied" : "Copy link"}
          </Button>
          {(slots.army.length > 0 || slots.clanCastle.length > 0) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onChange({ army: "", clanCastle: "" })}
            >
              <Trash2 aria-hidden />
              Clear
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

/** Slots of units this game data knows, so a stale link can't break the page. */
function known(slots: ArmySlot[] | null, units: ReadonlyMap<number, Unit>): ArmySlot[] {
  return (slots ?? []).filter((slot) => units.has(slot.id));
}

function RoomBar({ label, used, capacity }: { label: string; used: number; capacity: number }) {
  const over = used > capacity;
  const full = used >= capacity;
  return (
    <Meter.Root
      value={Math.min(used, capacity)}
      max={capacity}
      getAriaValueText={() => `${used} of ${capacity}`}
      className="flex flex-col gap-1 text-sm"
    >
      <div className="flex justify-between gap-2">
        {/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI links the label to the meter. */}
        <Meter.Label>{label}</Meter.Label>
        <span className={cn("tabular-nums", over ? "font-medium text-danger" : "text-muted")}>
          {used} / {capacity}
          {over && ` (${used - capacity} over)`}
        </span>
      </div>
      <Meter.Track className="h-2.5 overflow-hidden rounded-full bg-surface-3 shadow-[inset_0_1px_2px_var(--color-edge)]">
        <Meter.Indicator
          className={cn(
            "h-full rounded-full transition-[width] motion-reduce:transition-none",
            over
              ? "bg-danger"
              : full
                ? "bg-linear-to-b from-gold-hi to-gold"
                : "bg-linear-to-b from-accent-hi to-accent",
          )}
        />
      </Meter.Track>
    </Meter.Root>
  );
}

function UnitIcon({
  item,
  level,
  className,
}: {
  item: Upgradable;
  level: number;
  className: string;
}) {
  return (
    <GameIcon
      artKey={item.key}
      level={level}
      className={className}
      fallback={
        <span
          aria-hidden
          className={cn(
            "grid shrink-0 place-items-center rounded-lg bg-surface-3 font-display text-muted",
            className,
          )}
        >
          {item.name.charAt(0)}
        </span>
      }
    />
  );
}
