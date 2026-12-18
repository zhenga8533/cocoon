import type { Plan } from "@cocoon/core";
import { type ReactNode, useId } from "react";
import { Card } from "../components/Card";
import { RESOURCE_LABELS } from "../format";
import { BUDGETED, GOLD_PASS_STEPS, type PlanSettings } from "./settings";

const fieldClass =
  "rounded-lg border border-line bg-surface-2 px-2 py-1 text-fg disabled:opacity-50";

interface Props {
  plan: Plan;
  settings: PlanSettings;
  onChange: (changes: Partial<PlanSettings>) => void;
}

export function PlanSettingsCard({ plan, settings, onChange }: Props) {
  const townHalls = Array.from(
    { length: plan.maxTownHall - plan.minTargetTownHall + 1 },
    (_, i) => plan.minTargetTownHall + i,
  );
  const budgetOn = settings.budgetOn ?? false;

  return (
    <Card title="Plan">
      <div className="grid gap-6 md:grid-cols-3">
        <Group title="Goal">
          <Field label="Plan up to">
            {(id) => (
              <select
                id={id}
                value={plan.targetTownHall}
                onChange={(e) => onChange({ targetTownHall: Number(e.target.value) })}
                className={fieldClass}
              >
                {townHalls.map((level) => (
                  <option key={level} value={level}>
                    Town Hall {level}
                    {level === plan.townHallLevel ? " (current)" : ""}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {plan.targetTownHall > plan.townHallLevel && (
            <fieldset className="flex flex-col gap-1 text-sm">
              <legend className="mb-1 text-muted">Town Hall upgrades</legend>
              {(
                [
                  ["max", "After maxing the Town Hall before"],
                  ["rush", "As soon as a builder is free"],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="strategy"
                    value={value}
                    checked={plan.strategy === value}
                    onChange={() => onChange({ strategy: value })}
                    className="accent-accent"
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          )}
          <Field label="Builders">
            {(id) => (
              <span className="flex items-center gap-2">
                <NumberInput
                  id={id}
                  min={1}
                  max={10}
                  value={plan.builders}
                  onChange={(builders) => onChange({ builders })}
                />
                {settings.builders !== undefined && (
                  <button
                    type="button"
                    className="text-muted underline hover:text-fg"
                    onClick={() => onChange({ builders: undefined })}
                  >
                    Use my huts
                  </button>
                )}
              </span>
            )}
          </Field>
        </Group>

        <Group title="Boosts">
          {(
            [
              ["builder", "Gold Pass builder boost"],
              ["research", "Gold Pass research boost"],
            ] as const
          ).map(([key, label]) => (
            <Field key={key} label={label}>
              {(id) => (
                <select
                  id={id}
                  value={settings.goldPass?.[key] ?? 0}
                  onChange={(e) =>
                    onChange({ goldPass: { ...settings.goldPass, [key]: Number(e.target.value) } })
                  }
                  className={fieldClass}
                >
                  {GOLD_PASS_STEPS.map((step) => (
                    <option key={step} value={step}>
                      {step === 0 ? "None" : `${step}% faster`}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          ))}
          {(
            [
              ["builder", "Builder Potions"],
              ["lab", "Research Potions"],
              ["petHouse", "Pet Potions"],
            ] as const
          ).map(([pool, label]) => (
            <Field key={pool} label={label}>
              {(id) => (
                <NumberInput
                  id={id}
                  min={0}
                  max={999}
                  value={settings.potions?.[pool] ?? 0}
                  disabled={!plan.potionsKnown}
                  onChange={(n) => onChange({ potions: { ...settings.potions, [pool]: n } })}
                />
              )}
            </Field>
          ))}
          {!plan.potionsKnown && (
            <p className="text-muted text-xs">This game data has no potion strengths.</p>
          )}
        </Group>

        <Group title="Income">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={budgetOn}
              onChange={(e) => onChange({ budgetOn: e.target.checked })}
              className="accent-accent"
            />
            Wait until I can afford each upgrade
          </label>
          <table className="text-sm">
            <thead className="text-muted">
              <tr>
                <th className="pb-1 text-left font-normal">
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
                        label={`${RESOURCE_LABELS[resource]} in storage`}
                        min={0}
                        value={account.stored}
                        disabled={!budgetOn}
                        wide
                        onChange={(stored) => set({ stored })}
                      />
                    </td>
                    <td className="py-0.5">
                      <NumberInput
                        label={`${RESOURCE_LABELS[resource]} per day`}
                        min={0}
                        value={account.perDay}
                        disabled={!budgetOn}
                        wide
                        onChange={(perDay) => set({ perDay })}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-muted text-xs">
            Upgrades are paid when they start. Storage caps and loot from wars, raids and events
            aren't modelled: put an average in "Per day".
          </p>
        </Group>
      </div>
    </Card>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-medium text-muted text-sm uppercase tracking-wide">{title}</h3>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <label htmlFor={id}>{label}</label>
      {children(id)}
    </div>
  );
}

function NumberInput({
  id,
  label,
  value,
  min,
  max,
  disabled,
  wide,
  onChange,
}: {
  id?: string;
  label?: string;
  value: number;
  min: number;
  max?: number;
  disabled?: boolean;
  wide?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <input
      id={id}
      aria-label={label}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={value}
      disabled={disabled}
      onChange={(e) => {
        const n = Number(e.target.value);
        if (Number.isInteger(n) && n >= min && (max === undefined || n <= max)) onChange(n);
      }}
      className={`${fieldClass} ${wide ? "w-28" : "w-16"} tabular-nums`}
    />
  );
}
