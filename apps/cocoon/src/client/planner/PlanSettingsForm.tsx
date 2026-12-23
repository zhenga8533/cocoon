import { formatDuration, MAGIC_ITEMS, type MagicItem, type Plan } from "@cocoon/core";
import type { ReactNode } from "react";
import { formatAmount, RESOURCE_LABELS } from "../format";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { InfoTip } from "../ui/InfoTip";
import { NumberInput } from "../ui/NumberInput";
import { RadioGroup } from "../ui/RadioGroup";
import { Select } from "../ui/Select";
import { Switch } from "../ui/Switch";
import { BUDGETED, GOLD_PASS_STEPS, type VillagePlanSettings } from "./settings";
import { VILLAGE_WORDS } from "./village";

interface Props {
  plan: Plan;
  settings: VillagePlanSettings;
  onChange: (changes: Partial<VillagePlanSettings>) => void;
}

const GOLD_PASS_OPTIONS = GOLD_PASS_STEPS.map((step) => ({
  value: step as number,
  label: step === 0 ? "None" : `${step}% faster`,
}));

const strategies = (hall: string) =>
  [
    { value: "max", label: `After maxing the ${hall} before` },
    { value: "rush", label: "As soon as a builder is free" },
  ] as const;

const POTIONS = [
  ["builder", "Builder Potions"],
  ["lab", "Research Potions"],
  ["petHouse", "Pet Potions"],
] as const;

/** Book and Hammer pairs, by what they work on. */
const MAGIC_ROWS = [
  ["Building", "bookOfBuilding", "hammerOfBuilding"],
  ["Fighting", "bookOfFighting", "hammerOfFighting"],
  ["Spells", "bookOfSpells", "hammerOfSpells"],
  ["Heroes & pets", "bookOfHeroes", "hammerOfHeroes"],
] as const;

/** A helper's levels to pick from: none, then each level up to what the Town Hall allows. */
const helperLevelOptions = (helper: Plan["helpers"][number]) => [
  { value: 0, label: helper.exportLevel === 0 ? "None (from export)" : "None", short: "None" },
  ...Array.from({ length: helper.maxLevel }, (_, i) => ({
    value: i + 1,
    label: `Level ${i + 1}${i + 1 === helper.exportLevel ? " (from export)" : ""}`,
    short: `Level ${i + 1}`,
  })),
];

/** Upgrades listed under the magic items before the rest are summed up. */
const MAGIC_SHOWN = 5;

/**
 * The plan's settings, in four groups: one column in the sidebar, two across below it. The
 * Builder Base has only the first: the boosts, magic items and income are the home village's.
 */
export function PlanSettingsForm({ plan, settings, onChange }: Props) {
  const home = plan.village === "home";
  const { hall } = VILLAGE_WORDS[plan.village];
  const townHalls = Array.from(
    { length: plan.maxTownHall - plan.minTargetTownHall + 1 },
    (_, i) => plan.minTargetTownHall + i,
  ).map((level) => ({
    value: level,
    label: `${hall} ${level}${level === plan.townHallLevel ? " (current)" : ""}`,
    short: `${hall} ${level}`,
  }));
  const budgetOn = settings.budgetOn ?? false;
  const held = BUDGETED.filter((resource) => plan.storageCapacity[resource])
    .map(
      (resource) =>
        `${formatAmount(plan.storageCapacity[resource] ?? 0)} ${RESOURCE_LABELS[resource].toLowerCase()}`,
    )
    .join(", ");

  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-2 lg:grid-cols-1 [&>*]:min-w-0">
      <Group title="Goal">
        <Field aligned label="Plan up to">
          <Select
            value={plan.targetTownHall}
            onValueChange={(targetTownHall) => onChange({ targetTownHall })}
            options={townHalls}
          />
        </Field>
        {plan.targetTownHall > plan.townHallLevel && (
          <RadioGroup
            label={`Upgrade the ${hall}`}
            value={plan.strategy}
            onValueChange={(strategy) => onChange({ strategy })}
            options={strategies(hall)}
          />
        )}
        <Field
          aligned
          label="Builders"
          info={
            !home &&
            "The Master Builder works alone until O.T.T.O's Outpost stands, then O.T.T.O lends a hand."
          }
          description={
            settings.builders !== undefined && (
              <Button variant="link" size="sm" onClick={() => onChange({ builders: undefined })}>
                {home ? "Use my huts" : "Use my village's"}
              </Button>
            )
          }
        >
          <NumberInput
            min={1}
            max={10}
            value={plan.builders}
            onValueChange={(builders) => onChange({ builders })}
          />
        </Field>
      </Group>

      {!home && <ClockTowerSettings plan={plan} settings={settings} onChange={onChange} />}

      {home && (
        <>
          <Group title="Boosts">
            <Field aligned label="Gold Pass builders">
              <Select
                value={settings.goldPass?.builder ?? 0}
                onValueChange={(builder) =>
                  onChange({ goldPass: { ...settings.goldPass, builder } })
                }
                options={GOLD_PASS_OPTIONS}
              />
            </Field>
            <Field aligned label="Gold Pass research">
              <Select
                value={settings.goldPass?.research ?? 0}
                onValueChange={(research) =>
                  onChange({ goldPass: { ...settings.goldPass, research } })
                }
                options={GOLD_PASS_OPTIONS}
              />
            </Field>
            {POTIONS.map(([pool, label]) => (
              <Field aligned key={pool} label={label}>
                <NumberInput
                  min={0}
                  max={999}
                  value={settings.potions?.[pool] ?? 0}
                  disabled={!plan.potionsKnown}
                  onValueChange={(n) => onChange({ potions: { ...settings.potions, [pool]: n } })}
                />
              </Field>
            ))}
            {!plan.potionsKnown && (
              <p className="text-muted text-xs">This game data has no potion strengths.</p>
            )}
            {plan.helpers.length > 0 && (
              <>
                <Switch
                  checked={settings.helpers ?? true}
                  onCheckedChange={(on) => onChange({ helpers: on })}
                >
                  Put my helpers to work every day
                </Switch>
                {plan.helpers.map((helper) => (
                  <Field
                    aligned
                    key={helper.id}
                    label={helper.name}
                    description={
                      helper.level > 0
                        ? `${formatDuration(helper.secondsPerDay)} off ${
                            helper.pool === "builder" ? "a builder's upgrade" : "research"
                          } each day`
                        : "Not helping"
                    }
                  >
                    <Select
                      value={helper.level}
                      onValueChange={(level) =>
                        onChange({
                          helperLevels: { ...settings.helperLevels, [helper.id]: level },
                        })
                      }
                      options={helperLevelOptions(helper)}
                    />
                  </Field>
                ))}
              </>
            )}
          </Group>

          <Group
            title="Books and Hammers"
            info="Each one does the longest upgrade it can: books finish one, hammers do one from the start for free."
          >
            <table className="w-full table-fixed text-sm">
              <thead className="text-muted">
                <tr>
                  <th className="w-28 pb-1 text-left font-normal">
                    <span className="sr-only">Works on</span>
                  </th>
                  <th className="pb-1 text-left font-normal">Books</th>
                  <th className="pb-1 text-left font-normal">Hammers</th>
                </tr>
              </thead>
              <tbody>
                {MAGIC_ROWS.map(([label, ...pair]) => (
                  <tr key={label}>
                    <th scope="row" className="pr-2 text-left font-normal">
                      {label}
                    </th>
                    {pair.map((magicItem) => (
                      <td key={magicItem} className="py-0.5 pr-2 last:pr-0">
                        <MagicCount
                          magicItem={magicItem}
                          settings={settings}
                          onChange={onChange}
                          steppers={false}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <Field aligned label="Book of Everything">
              <MagicCount magicItem="bookOfEverything" settings={settings} onChange={onChange} />
            </Field>
            {plan.magicItemsUsed.length > 0 && (
              <ul className="flex flex-col gap-1 text-xs">
                {plan.magicItemsUsed.slice(0, MAGIC_SHOWN).map((task) => (
                  <li key={task.id}>
                    <span className="text-muted">
                      {task.magicItem && MAGIC_ITEMS[task.magicItem].name}:
                    </span>{" "}
                    {task.name} {task.level}, saves {formatDuration(task.savedSeconds ?? 0)}
                  </li>
                ))}
                {plan.magicItemsUsed.length > MAGIC_SHOWN && (
                  <li className="text-muted">
                    and {plan.magicItemsUsed.length - MAGIC_SHOWN} more, saving{" "}
                    {formatDuration(
                      plan.magicItemsUsed
                        .slice(MAGIC_SHOWN)
                        .reduce((sum, task) => sum + (task.savedSeconds ?? 0), 0),
                    )}
                  </li>
                )}
              </ul>
            )}
          </Group>

          <Group
            title="Income"
            info={
              <>
                <p>Upgrades are paid when they start.</p>
                <p>
                  Savings stop at what your storages and Town Hall hold, which grows as you upgrade
                  them.
                </p>
                <p>Loot from wars, raids and events isn't modelled: put an average in "Per day".</p>
              </>
            }
          >
            <Switch checked={budgetOn} onCheckedChange={(on) => onChange({ budgetOn: on })}>
              Wait until I can afford each upgrade
            </Switch>
            <table className="w-full table-fixed text-sm">
              <thead className="text-muted">
                <tr>
                  <th className="w-20 pb-1 text-left font-normal">
                    <span className="sr-only">Resource</span>
                  </th>
                  <th className="pb-1 text-left font-normal">In storage</th>
                  <th className="pb-1 text-left font-normal">Per day</th>
                </tr>
              </thead>
              <tbody>
                {BUDGETED.map((resource) => {
                  const account = settings.budget?.[resource] ?? { stored: 0, perDay: 0 };
                  const set = (changes: Partial<typeof account>) =>
                    onChange({
                      budget: { ...settings.budget, [resource]: { ...account, ...changes } },
                    });
                  return (
                    <tr key={resource}>
                      <th scope="row" className="pr-2 text-left font-normal">
                        {RESOURCE_LABELS[resource]}
                      </th>
                      <td className="py-0.5 pr-2">
                        <NumberInput
                          aria-label={`${RESOURCE_LABELS[resource]} in storage`}
                          value={account.stored}
                          disabled={!budgetOn}
                          steppers={false}
                          onValueChange={(stored) => set({ stored })}
                        />
                      </td>
                      <td className="py-0.5">
                        <NumberInput
                          aria-label={`${RESOURCE_LABELS[resource]} per day`}
                          value={account.perDay}
                          disabled={!budgetOn}
                          steppers={false}
                          onValueChange={(perDay) => set({ perDay })}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {held && <p className="text-muted text-xs">Your storages hold {held}.</p>}
          </Group>
        </>
      )}
    </div>
  );
}

/** One line describing the settings, shown while they're folded away. */
export function settingsSummary(plan: Plan, settings: VillagePlanSettings): string {
  const { hall } = VILLAGE_WORDS[plan.village];
  const parts = [
    plan.targetTownHall > plan.townHallLevel
      ? `Up to ${hall} ${plan.targetTownHall}`
      : `${hall} ${plan.townHallLevel}`,
    `${plan.builders} ${plan.builders === 1 ? "builder" : "builders"}`,
  ];
  const goldPass = Math.max(settings.goldPass?.builder ?? 0, settings.goldPass?.research ?? 0);
  if (goldPass > 0) parts.push("Gold Pass");
  const magic = Object.values(settings.magicItems ?? {}).reduce((sum, n) => sum + n, 0);
  if (magic > 0) parts.push(`${magic} ${magic === 1 ? "book or hammer" : "books and hammers"}`);
  if (settings.budgetOn) parts.push("income on");
  if (plan.helpers.some((h) => h.level > 0) && settings.helpers !== false) parts.push("helpers");
  if (plan.clockTower && settings.clockTower !== false) parts.push("Clock Tower");
  const towerPotions = settings.clockTowerPotions ?? 0;
  if (plan.clockTower && towerPotions > 0) {
    parts.push(`${towerPotions} ${towerPotions === 1 ? "potion" : "potions"}`);
  }
  return parts.join(" · ");
}

/**
 * The Builder Base's boosts: the Clock Tower's free boost and its potions. Potions, the Gold Pass,
 * helpers, Books and Hammers work at home only.
 */
function ClockTowerSettings({ plan, settings, onChange }: Props) {
  const tower = plan.clockTower;
  return (
    <Group
      title="Clock Tower"
      info={
        tower && (
          <>
            At level {tower.level}, builders and the Star Laboratory work {tower.factor}× as fast
            for {formatDuration(tower.boostSeconds)}, saving{" "}
            {formatDuration(tower.boostSeconds * (tower.factor - 1))} of work. Then it rests for{" "}
            {formatDuration(tower.cooldownSeconds)}.
          </>
        )
      }
    >
      {tower ? (
        <>
          <Switch
            checked={settings.clockTower ?? true}
            onCheckedChange={(on) => onChange({ clockTower: on })}
          >
            Use its free boost every time it's ready
          </Switch>
          <p className="text-muted text-xs">
            {tower.readyInSeconds > 0
              ? `Next boost in ${formatDuration(tower.readyInSeconds)}.`
              : "The boost is ready now."}
          </p>
          <Field aligned label="Clock Tower Potions">
            <NumberInput
              min={0}
              max={999}
              value={settings.clockTowerPotions ?? 0}
              onValueChange={(n) => onChange({ clockTowerPotions: n })}
            />
          </Field>
        </>
      ) : (
        <p className="text-muted text-xs">
          Once the Clock Tower is built, the plan uses its free boost.
        </p>
      )}
      <p className="text-muted text-xs">
        Potions, the Gold Pass, helpers, Books and Hammers work in the home village only.
      </p>
    </Group>
  );
}

function MagicCount({
  magicItem,
  settings,
  onChange,
  steppers,
}: {
  magicItem: MagicItem;
  settings: VillagePlanSettings;
  onChange: Props["onChange"];
  steppers?: boolean;
}) {
  return (
    <NumberInput
      aria-label={MAGIC_ITEMS[magicItem].name}
      min={0}
      max={999}
      value={settings.magicItems?.[magicItem] ?? 0}
      {...(steppers === undefined ? {} : { steppers })}
      onValueChange={(n) => onChange({ magicItems: { ...settings.magicItems, [magicItem]: n } })}
    />
  );
}

function Group({
  title,
  info,
  children,
}: {
  title: string;
  /** How these settings work, behind an ⓘ beside the title. */
  info?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-1">
        <h3 className="font-medium text-muted text-xs uppercase tracking-wide">{title}</h3>
        {info && <InfoTip label={`About ${title}`}>{info}</InfoTip>}
      </div>
      {children}
    </div>
  );
}
