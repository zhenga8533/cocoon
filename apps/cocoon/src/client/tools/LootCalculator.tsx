import { availableLoot, fullStorage, hallDifferencePercent, type LootAmounts } from "@cocoon/core";
import type { GameDataBundle, LootRules } from "@cocoon/game-data";
import { Coins, Vault } from "lucide-react";
import { useState } from "react";
import { formatAmount, formatWhole, RESOURCE_LABELS } from "../format";
import { ResourceIcon } from "../planner/ResourceIcon";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { NumberInput } from "../ui/NumberInput";
import { TownHallSelect } from "./TownHallSelect";

const RESOURCES = ["gold", "elixir", "darkElixir"] as const;
const EMPTY: LootAmounts = { gold: 0, elixir: 0, darkElixir: 0 };

/** How much of your village an attack can take, by the attacker's Town Hall. */
export function LootCalculator({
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
  // Storages start full for the Town Hall, until the player types their own amounts.
  const [typedStorages, setStorages] = useState<LootAmounts | null>(null);
  const [collectors, setCollectors] = useState<LootAmounts>(EMPTY);
  const rules = bundle.loot;
  if (!rules) return <p className="text-muted">This game data has no loot rules.</p>;

  const storages = typedStorages ?? fullStorage(bundle, townHall);
  const village = { storages, collectors };
  const attackers = Array.from({ length: 9 }, (_, i) => townHall - 4 + i).filter(
    (level) => level >= 1 && level <= maxTownHall,
  );
  const same = availableLoot(rules, village, townHall, townHall);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
      <Card
        title="Your village"
        icon={<Vault />}
        description={
          typedStorages
            ? "What you hold now."
            : `Storages start full for Town Hall ${townHall}: type what you hold.`
        }
      >
        <TownHallSelect value={townHall} max={maxTownHall} onValueChange={onTownHallChange} />
        <Amounts
          title="In storages and the Town Hall"
          values={storages}
          onChange={(resource, amount) => setStorages({ ...storages, [resource]: amount })}
        />
        <Amounts
          title="In mines, collectors and drills"
          values={collectors}
          onChange={(resource, amount) => setCollectors({ ...collectors, [resource]: amount })}
        />
      </Card>

      <Card title="Loot at risk" icon={<Coins />} tone="gold">
        <p className="text-muted text-sm">An attacker at Town Hall {townHall} can take up to:</p>
        <ul className="grid grid-cols-3 gap-2">
          {RESOURCES.map((resource) => (
            <li
              key={resource}
              className="flex flex-col items-center gap-1 rounded-xl border border-line bg-surface-2/60 px-2 py-3"
            >
              <ResourceIcon resource={resource} className="size-6" />
              <span className="font-display text-lg tabular-nums">
                {formatWhole(same[resource])}
              </span>
              <span className="text-muted text-xs">{RESOURCE_LABELS[resource]}</span>
            </li>
          ))}
        </ul>
        <HallTable rules={rules} village={village} defender={townHall} attackers={attackers} />
        <p className="border-line border-t pt-3 text-muted text-xs">
          From the game data: a share of each storage up to your Town Hall's cap, a share of what
          collectors hold, then more for attackers below your Town Hall and less for those above. An
          estimate: the game rounds as it goes.
        </p>
      </Card>
    </div>
  );
}

function Amounts({
  title,
  values,
  onChange,
}: {
  title: string;
  values: LootAmounts;
  onChange: (resource: keyof LootAmounts, amount: number) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-medium text-sm">{title}</legend>
      {RESOURCES.map((resource) => (
        <div key={resource} className="flex items-center gap-3">
          <ResourceIcon resource={resource} />
          <span className="mr-auto text-sm">{RESOURCE_LABELS[resource]}</span>
          <NumberInput
            aria-label={`${RESOURCE_LABELS[resource]} ${title.toLowerCase()}`}
            value={values[resource]}
            onValueChange={(amount) => onChange(resource, amount)}
            steppers={false}
            max={999_999_999}
            className="w-36"
          />
        </div>
      ))}
    </fieldset>
  );
}

function HallTable({
  rules,
  village,
  defender,
  attackers,
}: {
  rules: LootRules;
  village: { storages: LootAmounts; collectors: LootAmounts };
  defender: number;
  attackers: number[];
}) {
  return (
    <table className="w-full text-sm">
      <caption className="mb-2 text-left font-medium">By the attacker's Town Hall</caption>
      <thead className="text-left text-muted">
        <tr>
          <th className="pb-2 font-normal">Attacker</th>
          {RESOURCES.map((resource) => (
            <th key={resource} className="pb-2 text-right font-normal">
              <span className="inline-flex items-center gap-1">
                <ResourceIcon resource={resource} />
                <span className="sr-only">{RESOURCE_LABELS[resource]}</span>
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {attackers.map((attacker) => {
          const loot = availableLoot(rules, village, defender, attacker);
          return (
            <tr
              key={attacker}
              aria-current={attacker === defender ? "true" : undefined}
              className={cn("border-line border-t", attacker === defender && "bg-gold/10")}
            >
              <td className="py-1.5">
                TH {attacker}{" "}
                <span className="text-muted text-xs">
                  {hallDifferencePercent(rules, attacker, defender)}%
                </span>
              </td>
              {RESOURCES.map((resource) => (
                <td key={resource} className="py-1.5 text-right">
                  {formatAmount(loot[resource])}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
