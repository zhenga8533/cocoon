import { Switch as BaseSwitch } from "@base-ui/react/switch";
import type { ReactNode } from "react";

/** An on/off control with its label beside it. */
export function Switch({
  checked,
  onCheckedChange,
  children,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: Switch.Root renders the control inside.
    <label className="flex items-center gap-3 text-sm">
      <BaseSwitch.Root
        checked={checked}
        onCheckedChange={(next) => onCheckedChange(next)}
        className="relative flex h-5 w-9 shrink-0 rounded-full border border-line bg-surface-3 p-0.5 transition-colors data-checked:border-accent data-checked:bg-accent"
      >
        <BaseSwitch.Thumb className="size-3.5 rounded-full bg-fg transition-transform data-checked:translate-x-4 data-checked:bg-accent-fg" />
      </BaseSwitch.Root>
      {children}
    </label>
  );
}
