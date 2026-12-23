import { armyCapacity, maxLevelAt, unitLevelOf, zapQuake } from "@cocoon/core";
import type { GameDataBundle, Upgradable } from "@cocoon/game-data";
import { Crosshair, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { GameIcon } from "../components/GameIcon";
import { formatWhole } from "../format";
import { Card } from "../ui/Card";
import { Field } from "../ui/Field";
import { Select } from "../ui/Select";
import type { SavedVillage } from "../villages";
import { TownHallSelect } from "./TownHallSelect";

const DEFAULT_TARGET = "air-defense";

/**
 * How many Lightning spells, after how many Earthquakes, destroy a building: the classic
 * "zap-quake" on an Air Defense. Hero equipment that strikes a building once (a Fireball, a Giant
 * Arrow…) can soften it first.
 */
export function SpellCalculator({
  bundle,
  townHall,
  maxTownHall,
  onTownHallChange,
  saved,
}: {
  bundle: GameDataBundle;
  townHall: number;
  maxTownHall: number;
  onTownHallChange: (level: number) => void;
  /** The picked village, for the levels its spells and equipment are at. */
  saved: SavedVillage | undefined;
}) {
  const home = (key: string) => bundle.items.find((i) => i.key === key && i.village === "home");
  const lightning = home("lightning-spell");
  const earthquake = home("earthquake-spell");
  const targets = useMemo(
    () =>
      bundle.items
        .filter(
          (i) =>
            i.village === "home" &&
            i.kind === "building" &&
            i.key !== "wall" &&
            i.levels.some((l) => l.hitpoints),
        )
        .toSorted((a, b) => a.name.localeCompare(b.name)),
    [bundle],
  );
  const strikers = useMemo(
    () =>
      bundle.items
        .filter((i) => i.kind === "equipment" && i.levels.some((l) => l.strikeDamage))
        .toSorted((a, b) => a.name.localeCompare(b.name)),
    [bundle],
  );

  const [targetKey, setTargetKey] = useState(DEFAULT_TARGET);
  /** Chosen level of each striking equipment by key; 0 or missing when not used. */
  const [strikeLevels, setStrikeLevels] = useState<Record<string, number>>({});
  const [chosenTargetLevel, setTargetLevel] = useState<number | null>(null);
  const [chosenZapLevel, setZapLevel] = useState<number | null>(null);
  const [chosenQuakeLevel, setQuakeLevel] = useState<number | null>(null);

  const target = targets.find((t) => t.key === targetKey) ?? targets[0];
  if (!lightning || !earthquake || !target) {
    return <p className="text-muted">This game data has no Lightning or Earthquake spells.</p>;
  }

  const zapMax = maxLevelAt(lightning, townHall);
  const quakeMax = maxLevelAt(earthquake, townHall);
  /** The level the picked village has something at; 0 when it hasn't or none is picked. */
  const own = (item: Upgradable) => (saved ? unitLevelOf(saved.village, item) : 0);
  const zapLevel = Math.min(chosenZapLevel ?? (own(lightning) || zapMax), zapMax);
  const quakeLevel = Math.min(chosenQuakeLevel ?? (own(earthquake) || quakeMax), quakeMax);
  const targetLevel = Math.min(
    chosenTargetLevel ?? (maxLevelAt(target, townHall) || target.levels.length),
    target.levels.length,
  );
  const hitpoints = target.levels[targetLevel - 1]?.hitpoints ?? 0;
  const capacity = armyCapacity(bundle, townHall);
  const armySpace = capacity.army.spells;
  const maxSpace = armySpace + capacity.clanCastle.spells;
  const strikes = strikers
    .map((item) => {
      const level = Math.min(strikeLevels[item.key] ?? 0, maxLevelAt(item, townHall));
      return { item, level, damage: item.levels[level - 1]?.strikeDamage ?? 0 };
    })
    .filter(({ level }) => level > 0);
  const strikeDamage = strikes.reduce((sum, strike) => sum + strike.damage, 0);
  const availableStrikers = strikers.filter((item) => maxLevelAt(item, townHall) > 0);
  const zap = lightning.levels[zapLevel - 1]?.spellDamage;
  const quake = earthquake.levels[quakeLevel - 1]?.spellDamage;

  const plans =
    zap && zapLevel > 0
      ? zapQuake({
          hitpoints,
          lightning: zap,
          // Before Earthquakes unlock, only plans without one make sense.
          earthquake: quake && quakeLevel > 0 ? quake : { hits: 1 },
          maxSpace,
          lightningSpace: lightning.housingSpace ?? 1,
          earthquakeSpace: quakeLevel > 0 ? (earthquake.housingSpace ?? 1) : maxSpace + 1,
          strikeDamage,
        })
      : [];
  const strikesAlone = strikeDamage >= hitpoints && hitpoints > 0;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
      <Card title="Your spells" icon={<Zap />}>
        <TownHallSelect value={townHall} max={maxTownHall} onValueChange={onTownHallChange} />
        <LevelSelect
          label="Lightning Spell"
          item={lightning}
          max={zapMax}
          own={own(lightning)}
          value={zapLevel}
          onValueChange={setZapLevel}
        />
        <LevelSelect
          label="Earthquake Spell"
          item={earthquake}
          max={quakeMax}
          own={own(earthquake)}
          value={quakeLevel}
          onValueChange={setQuakeLevel}
        />
        {availableStrikers.length > 0 && (
          <section
            aria-label="Hero equipment"
            className="flex flex-col gap-3 border-line border-t pt-4"
          >
            <div>
              <h3 className="font-medium text-sm">Hero equipment</h3>
              <p className="text-muted text-xs">Abilities that hit the target once.</p>
            </div>
            {availableStrikers.map((item) => (
              <StrikeSelect
                key={item.key}
                item={item}
                own={own(item)}
                max={maxLevelAt(item, townHall)}
                value={Math.min(strikeLevels[item.key] ?? 0, maxLevelAt(item, townHall))}
                onValueChange={(level) =>
                  setStrikeLevels((levels) => ({ ...levels, [item.key]: level }))
                }
              />
            ))}
          </section>
        )}
      </Card>

      <Card
        title={`${target.name} ${targetLevel}`}
        description={`${formatWhole(hitpoints)} hitpoints`}
        icon={<Crosshair />}
        info={
          <>
            From the game data: Lightning damage and the share of a building's hitpoints an
            Earthquake takes. Each further Earthquake on the same building takes a third, then a
            fifth, a seventh… of the first. Hero equipment hits once each, for its ability's damage.
            Clan Castle spells are counted at your levels.
          </>
        }
        tone="sky"
        actions={<GameIcon artKey={target.key} level={targetLevel} className="-my-2 size-12" />}
      >
        <div className="grid grid-cols-1 gap-3 border-line border-b pb-4 sm:grid-cols-2">
          <Field label="Target" stacked>
            <Select
              value={target.key}
              onValueChange={(key) => {
                setTargetKey(key);
                setTargetLevel(null);
              }}
              options={targets.map((t) => ({ value: t.key, label: t.name }))}
            />
          </Field>
          <LevelSelect
            label="Target level"
            item={target}
            max={target.levels.length}
            value={targetLevel}
            onValueChange={setTargetLevel}
            stacked
          />
        </div>
        {strikeDamage > 0 && !strikesAlone && (
          <p className="text-sm">
            {strikes.map((s) => s.item.name).join(" and ")}{" "}
            {strikes.length === 1 ? "takes" : "take"} {formatWhole(strikeDamage)} off first.
          </p>
        )}
        {strikesAlone ? (
          <p className="text-sm">
            {strikes.map((s) => s.item.name).join(" and ")}{" "}
            {strikes.length === 1 ? "destroys" : "destroy"} it without spells.
          </p>
        ) : zapLevel === 0 ? (
          <p className="text-muted text-sm">
            Lightning unlocks at Town Hall {lightning.levels[0]?.hallLevel}.
          </p>
        ) : plans.length === 0 ? (
          <p className="text-muted text-sm">
            Takes more than the {maxSpace} spell room Town Hall {townHall} has.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-muted">
              <tr>
                <th className="pb-2 font-normal">Earthquakes</th>
                <th className="pb-2 font-normal">Lightning</th>
                <th className="pb-2 text-right font-normal">Spell room</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {plans.map((plan) => (
                <tr key={plan.earthquakes} className="border-line border-t">
                  <td className="py-2">{plan.earthquakes}</td>
                  <td className="py-2">{plan.lightnings}</td>
                  <td className="py-2 text-right">
                    {plan.space}
                    {plan.space > armySpace && (
                      <span className="text-muted text-xs"> with Clan Castle</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

const yours = (level: number, own: number) => (level === own ? " (yours)" : "");

/** A striking piece of hero equipment: not used, or at a level. */
function StrikeSelect({
  item,
  own,
  max,
  value,
  onValueChange,
}: {
  item: Upgradable;
  /** The level the picked village has it at, marked in the list. */
  own: number;
  max: number;
  value: number;
  onValueChange: (level: number) => void;
}) {
  return (
    <Field
      aligned
      label={
        <span className="flex items-center gap-2">
          <GameIcon
            artKey={item.key}
            className="size-7"
            fallback={
              <span
                aria-hidden
                className="grid size-7 shrink-0 place-items-center rounded-md bg-surface-3 font-display text-muted text-xs"
              >
                {item.name.charAt(0)}
              </span>
            }
          />
          {item.name}
        </span>
      }
    >
      <Select
        value={value}
        onValueChange={onValueChange}
        options={[
          { value: 0, label: "Not used" },
          ...Array.from({ length: max }, (_, i) => {
            const level = max - i;
            const damage = item.levels[level - 1]?.strikeDamage ?? 0;
            return {
              value: level,
              label: `Level ${level} · ${formatWhole(damage)}${yours(level, own)}`,
              short: `Level ${level}`,
            };
          }),
        ]}
      />
    </Field>
  );
}

function LevelSelect({
  label,
  item,
  own = 0,
  max,
  value,
  onValueChange,
  stacked = false,
}: {
  label: string;
  item: Upgradable;
  /** The level the picked village has it at, marked in the list. */
  own?: number;
  max: number;
  value: number;
  onValueChange: (level: number) => void;
  /** Label above the control instead of beside it. */
  stacked?: boolean;
}) {
  if (max === 0) {
    return (
      <Field label={label} stacked={stacked}>
        <span className="text-muted text-sm">Unlocks at Town Hall {item.levels[0]?.hallLevel}</span>
      </Field>
    );
  }
  return (
    <Field label={label} stacked={stacked} aligned={!stacked}>
      <Select
        value={value}
        onValueChange={onValueChange}
        options={Array.from({ length: max }, (_, i) => ({
          value: max - i,
          label: `Level ${max - i}${yours(max - i, own)}`,
          short: `Level ${max - i}`,
        }))}
      />
    </Field>
  );
}
