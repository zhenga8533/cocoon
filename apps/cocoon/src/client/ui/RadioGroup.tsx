import { Radio } from "@base-ui/react/radio";
import { RadioGroup as BaseRadioGroup } from "@base-ui/react/radio-group";
import { type ReactNode, useId } from "react";

export interface RadioOption<Value extends string> {
  value: Value;
  label: ReactNode;
}

export function RadioGroup<Value extends string>({
  value,
  onValueChange,
  options,
  label,
}: {
  value: Value;
  onValueChange: (value: Value) => void;
  options: readonly RadioOption<Value>[];
  label: ReactNode;
}) {
  const labelId = useId();
  return (
    <BaseRadioGroup
      value={value}
      onValueChange={(next) => onValueChange(next as Value)}
      className="flex flex-col gap-1.5 text-sm"
      aria-labelledby={labelId}
    >
      <span id={labelId} className="mb-0.5 text-muted">
        {label}
      </span>
      {options.map((option) => (
        // biome-ignore lint/a11y/noLabelWithoutControl: Radio.Root renders the control inside.
        <label key={option.value} className="flex items-center gap-2">
          <Radio.Root
            value={option.value}
            className="flex size-4 items-center justify-center rounded-full border border-line bg-surface-2 data-checked:border-accent"
          >
            <Radio.Indicator className="size-2 rounded-full bg-accent" />
          </Radio.Root>
          {option.label}
        </label>
      ))}
    </BaseRadioGroup>
  );
}
