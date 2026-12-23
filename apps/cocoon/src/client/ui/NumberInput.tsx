import { NumberField } from "@base-ui/react/number-field";
import { Minus, Plus } from "lucide-react";
import { cn } from "./cn";

const stepper =
  "flex size-9 items-center justify-center text-muted hover:bg-surface-3 hover:text-fg focus-visible:-outline-offset-2 data-disabled:opacity-50";

/**
 * A whole-number field with steppers. Typing an out-of-range value clamps it on blur; the value
 * passed to `onValueChange` is always a whole number within `min` and `max`.
 */
export function NumberInput({
  value,
  onValueChange,
  min = 0,
  max,
  step = 1,
  disabled,
  steppers = true,
  className,
  "aria-label": ariaLabel,
}: {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  /** −/+ buttons; leave them off for large amounts, which are typed. */
  steppers?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <NumberField.Root
      value={value}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      format={{ maximumFractionDigits: 0 }}
      onValueChange={(next) => {
        if (next === null || !Number.isFinite(next)) return;
        const clamped = Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min, Math.round(next)));
        onValueChange(clamped);
      }}
      className={className}
    >
      <NumberField.Group className="flex h-9 overflow-hidden rounded-lg border border-line bg-surface-2 outline-accent has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2">
        {steppers && (
          <NumberField.Decrement
            aria-label={ariaLabel ? `Decrease ${ariaLabel}` : "Decrease"}
            className={stepper}
          >
            <Minus className="size-3.5" />
          </NumberField.Decrement>
        )}
        <NumberField.Input
          aria-label={ariaLabel}
          className={cn(
            "min-w-0 bg-transparent px-2 text-fg tabular-nums outline-none focus-visible:bg-surface-3",
            steppers ? "w-[8ch] grow border-line border-x text-center" : "w-full text-right",
          )}
        />
        {steppers && (
          <NumberField.Increment
            aria-label={ariaLabel ? `Increase ${ariaLabel}` : "Increase"}
            className={stepper}
          >
            <Plus className="size-3.5" />
          </NumberField.Increment>
        )}
      </NumberField.Group>
    </NumberField.Root>
  );
}
