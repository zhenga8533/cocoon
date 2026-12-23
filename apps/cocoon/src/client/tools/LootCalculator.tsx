import {
  availableLoot,
  fullStorage,
  hallDifferencePercent,
  type LootAmounts,
  warLoot,
} from "@cocoon/core";
import type { GameDataBundle, LootRules } from "@cocoon/game-data";
import { Coins, Swords, Vault } from "lucide-react";
import { type ReactNode, useState } from "react";
import { formatAmount, formatWhole, RESOURCE_LABELS } from "../format";
import { ResourceIcon } from "../planner/ResourceIcon";
import { Card } from "../ui/Card";
import { cn } from "../ui/cn";
import { NumberInput } from "../ui/NumberInput";
import { Tabs } from "../ui/Tabs";
import { TownHallSelect } from "./TownHallSelect";

const RESOURCES = ["gold", "elixir", "darkElixir"] as const;
const EMPTY: LootAmounts = { gold: 0, elixir: 0, darkElixir: 0 };

interface Props {
  bundle: GameDataBundle;
  townHall: number;
  maxTownHall: number;
  onTownHallChange: (level: number) => void;
}

/** What an attack takes from your village, or what one pays in a clan war. */
export function LootCalculator({
  warBase,
  onWarBaseChange,
  ...props
}: Props & {
  /** The Town Hall of the war base shown; undefined for ordinary attacks. */
  warBase: number | undefined;
  onWarBaseChange: (level: number | undefined) => void;
}) {
  const { bundle, townHall, maxTownHall } = props;
  const rules = bundle.loot;
  if (!rules || !warLoot(rules, 1)) return <VillageLootCalculator {...props} />;
  return (
    <Tabs
      label="Kind of attack"
      value={warBase === undefined ? "village" : "war"}
      onValueChange={(next) => onWarBaseChange(next === "war" ? townHall : undefined)}
      tabs={[
        { value: "village", label: "Attacks on you" },
        { value: "war", label: "Clan war" },
      ]}
    >
      {warBase === undefined ? (
        <VillageLootCalculator {...props} />
      ) : (
        <WarLoot
          rules={rules}
          base={Math.min(maxTownHall, warBase)}
          max={maxTownHall}
          onBaseChange={onWarBaseChange}
        />
      )}
    </Tabs>
  );
}

/** What attacking a war base pays, by the base's Town Hall. */
function WarLoot({
  rules,
  base,
  max,
  onBaseChange,
}: {
  rules: LootRules;
  base: number;
  max: number;
  onBaseChange: (level: number) => void;
}) {
  const loot = warLoot(rules, base);
  if (!loot) return null;
  const bases = Array.from({ length: 9 }, (_, i) => base + 4 - i).filter(
    (level) => level >= 1 && level <= max,
  );
  return (
    <Card
      title="War loot"
      info={
        <>
          From the game data. War loot is a bonus set by the base you attack: nothing is taken from
          your opponent's storages, and your own Town Hall makes no difference. How much of it you
          get depends on your attack and on how the war ends. The equipment tool counts ore from
          wars.
        </>
      }
      icon={<Swords />}
      tone="danger"
      className="max-w-2xl"
    >
      <TownHallSelect label="Enemy Town Hall" value={base} max={max} onValueChange={onBaseChange} />
      <p className="text-muted text-sm">Attacking a Town Hall {base} base in war pays up to:</p>
      <LootTiles loot={loot} />
      <table className="w-full text-sm">
        <caption className="mb-2 text-left font-medium">By the enemy's Town Hall</caption>
        <LootHead first="Base" />
        <tbody className="tabular-nums">
          {bases.map((level) => (
            <LootRow
              key={level}
              label={`TH ${level}`}
              loot={warLoot(rules, level) ?? EMPTY}
              current={level === base}
            />
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** How much of your village an attack can take, by the attacker's Town Hall. */
function VillageLootCalculator({ bundle, townHall, maxTownHall, onTownHallChange }: Props) {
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

      <Card
        title="Loot at risk"
        info={
          <>
            From the game data: a share of each storage up to your Town Hall's cap, a share of what
            collectors hold, then more for attackers below your Town Hall and less for those above.
            An estimate: the game rounds as it goes.
          </>
        }
        icon={<Coins />}
        tone="gold"
      >
        <p className="text-muted text-sm">An attacker at Town Hall {townHall} can take up to:</p>
        <LootTiles loot={same} />
        <HallTable rules={rules} village={village} defender={townHall} attackers={attackers} />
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
      <LootHead first="Attacker" />
      <tbody className="tabular-nums">
        {attackers.map((attacker) => {
          const loot = availableLoot(rules, village, defender, attacker);
          return (
            <LootRow
              key={attacker}
              label={
                <>
                  TH {attacker}{" "}
                  <span className="text-muted text-xs">
                    {hallDifferencePercent(rules, attacker, defender)}%
                  </span>
                </>
              }
              loot={loot}
              current={attacker === defender}
            />
          );
        })}
      </tbody>
    </table>
  );
}

/** One amount per resource, side by side. */
function LootTiles({ loot }: { loot: LootAmounts }) {
  return (
    <ul className="grid grid-cols-3 gap-2">
      {RESOURCES.map((resource) => (
        <li
          key={resource}
          className="flex flex-col items-center gap-1 rounded-xl border border-line bg-surface-2/60 px-2 py-3"
        >
          <ResourceIcon resource={resource} className="size-6" />
          <span className="font-display text-lg tabular-nums">{formatWhole(loot[resource])}</span>
          <span className="text-muted text-xs">{RESOURCE_LABELS[resource]}</span>
        </li>
      ))}
    </ul>
  );
}

function LootHead({ first }: { first: string }) {
  return (
    <thead className="text-left text-muted">
      <tr>
        <th scope="col" className="pb-2 font-normal">
          {first}
        </th>
        {RESOURCES.map((resource) => (
          <th key={resource} scope="col" className="pb-2 text-right font-normal">
            <span className="inline-flex items-center gap-1">
              <ResourceIcon resource={resource} />
              <span className="sr-only">{RESOURCE_LABELS[resource]}</span>
            </span>
          </th>
        ))}
      </tr>
    </thead>
  );
}

function LootRow({
  label,
  loot,
  current,
}: {
  label: ReactNode;
  loot: LootAmounts;
  /** The Town Hall picked above, highlighted. */
  current: boolean;
}) {
  return (
    <tr
      aria-current={current ? "true" : undefined}
      className={cn("border-line border-t", current && "bg-gold/10")}
    >
      <th scope="row" className="py-1.5 text-left font-normal">
        {label}
      </th>
      {RESOURCES.map((resource) => (
        <td key={resource} className="py-1.5 text-right">
          {formatAmount(loot[resource])}
        </td>
      ))}
    </tr>
  );
}
