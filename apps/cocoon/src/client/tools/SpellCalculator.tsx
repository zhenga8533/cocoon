import { armyCapacity, maxLevelAt, zapQuake } from "@cocoon/core";
import type { GameDataBundle, Upgradable } from "@cocoon/game-data";
import { Crosshair, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { GameIcon } from "../components/GameIcon";
import { formatWhole } from "../format";
import { Card } from "../ui/Card";
import { Field } from "../ui/Field";
import { Select } from "../ui/Select";
import { TownHallSelect } from "./TownHallSelect";

const DEFAULT_TARGET = "air-defense";

/**
 * How many Lightning spells, after how many Earthquakes, destroy a building: the classic
 * "zap-quake" on an Air Defense.
 */
export function SpellCalculator({
  bundle,
  townHall,
  maxTownHall,
  onTownHallChange,
}: {
  bundle: GameDataBundle;
  townHall: number;
  maxTownHall: number;
  onTownHallChange: (level: number) => void;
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

  const [targetKey, setTargetKey] = useState(DEFAULT_TARGET);
  const [chosenTargetLevel, setTargetLevel] = useState<number | null>(null);
  const [chosenZapLevel, setZapLevel] = useState<number | null>(null);
  const [chosenQuakeLevel, setQuakeLevel] = useState<number | null>(null);

  const target = targets.find((t) => t.key === targetKey) ?? targets[0];
  if (!lightning || !earthquake || !target) {
    return <p className="text-muted">This game data has no Lightning or Earthquake spells.</p>;
  }

  const zapMax = maxLevelAt(lightning, townHall);
  const quakeMax = maxLevelAt(earthquake, townHall);
  const zapLevel = Math.min(chosenZapLevel ?? zapMax, zapMax);
  const quakeLevel = Math.min(chosenQuakeLevel ?? quakeMax, quakeMax);
  const targetLevel = Math.min(
    chosenTargetLevel ?? (maxLevelAt(target, townHall) || target.levels.length),
    target.levels.length,
  );
  const hitpoints = target.levels[targetLevel - 1]?.hitpoints ?? 0;
  const capacity = armyCapacity(bundle, townHall);
  const armySpace = capacity.army.spells;
  const maxSpace = armySpace + capacity.clanCastle.spells;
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
        })
      : [];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
      <Card title="Spells and target" icon={<Crosshair />}>
        <TownHallSelect value={townHall} max={maxTownHall} onValueChange={onTownHallChange} />
        <LevelSelect
          label="Lightning Spell"
          item={lightning}
          max={zapMax}
          value={zapLevel}
          onValueChange={setZapLevel}
        />
        <LevelSelect
          label="Earthquake Spell"
          item={earthquake}
          max={quakeMax}
          value={quakeLevel}
          onValueChange={setQuakeLevel}
        />
        <div className="flex flex-col gap-3 border-line border-t pt-4">
          <Field label="Target">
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
          />
        </div>
      </Card>

      <Card
        title={`${target.name} ${targetLevel}`}
        description={`${formatWhole(hitpoints)} hitpoints`}
        icon={<Zap />}
        tone="sky"
        actions={<GameIcon artKey={target.key} level={targetLevel} className="-my-2 size-12" />}
      >
        {zapLevel === 0 ? (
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
        <p className="border-line border-t pt-3 text-muted text-xs">
          From the game data: Lightning damage and the share of a building's hitpoints an Earthquake
          takes. Each further Earthquake on the same building takes a third, then a fifth, a
          seventh… of the first. Clan Castle spells are counted at your levels.
        </p>
      </Card>
    </div>
  );
}

function LevelSelect({
  label,
  item,
  max,
  value,
  onValueChange,
}: {
  label: string;
  item: Upgradable;
  max: number;
  value: number;
  onValueChange: (level: number) => void;
}) {
  if (max === 0) {
    return (
      <Field label={label}>
        <span className="text-muted text-sm">Unlocks at Town Hall {item.levels[0]?.hallLevel}</span>
      </Field>
    );
  }
  return (
    <Field label={label}>
      <Select
        value={value}
        onValueChange={onValueChange}
        options={Array.from({ length: max }, (_, i) => ({
          value: max - i,
          label: `Level ${max - i}`,
        }))}
      />
    </Field>
  );
}
