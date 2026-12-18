import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronsUpDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export interface SelectOption<Value> {
  value: Value;
  label: ReactNode;
}

/** A single-choice dropdown. Put it in a `Field` for its label, or pass `aria-label`. */
export function Select<Value>({
  value,
  onValueChange,
  options,
  className,
  "aria-label": ariaLabel,
  disabled,
}: {
  value: Value;
  onValueChange: (value: Value) => void;
  options: readonly SelectOption<Value>[];
  className?: string;
  "aria-label"?: string;
  disabled?: boolean;
}) {
  return (
    <BaseSelect.Root
      items={options as SelectOption<Value>[]}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next as Value);
      }}
      disabled={disabled}
    >
      <BaseSelect.Trigger
        aria-label={ariaLabel}
        className={cn(
          "flex h-9 min-w-36 items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 pr-2 pl-3 text-fg text-sm hover:bg-surface-3 data-disabled:opacity-50 data-popup-open:bg-surface-3",
          className,
        )}
      >
        <BaseSelect.Value />
        <BaseSelect.Icon className="text-muted">
          <ChevronsUpDown className="size-4" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner className="z-50 outline-none" sideOffset={4}>
          <BaseSelect.Popup className="min-w-(--anchor-width) origin-(--transform-origin) rounded-lg border border-line bg-surface-2 p-1 text-fg shadow-xl transition-[scale,opacity] duration-100 data-ending-style:scale-95 data-starting-style:scale-95 data-ending-style:opacity-0 data-starting-style:opacity-0">
            <BaseSelect.List className="max-h-(--available-height) overflow-y-auto">
              {options.map((option) => (
                <BaseSelect.Item
                  key={String(option.value)}
                  value={option.value}
                  className="grid cursor-default grid-cols-[1rem_1fr] items-center gap-2 rounded-md py-1.5 pr-4 pl-2 text-sm outline-none select-none data-highlighted:bg-surface-3"
                >
                  <BaseSelect.ItemIndicator className="col-start-1 text-accent">
                    <Check className="size-4" />
                  </BaseSelect.ItemIndicator>
                  <BaseSelect.ItemText className="col-start-2">{option.label}</BaseSelect.ItemText>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
