import { Field as BaseField } from "@base-ui/react/field";
import type { ReactNode } from "react";
import { cn } from "./cn";
import { InfoTip } from "./InfoTip";

/**
 * A label beside (or above) one control. Base UI wires the label to any Base UI control inside,
 * so `Select`, `NumberInput`, `Switch` and `Input` need no ids.
 */
export function Field({
  label,
  description,
  info,
  children,
  stacked = false,
  aligned = false,
  className,
}: {
  label: ReactNode;
  description?: ReactNode;
  /** How it works, behind an ⓘ beside the label. */
  info?: ReactNode;
  children: ReactNode;
  /** Label above the control instead of beside it. */
  stacked?: boolean;
  /** Control in a fixed column on the right, so that a list of fields lines up. */
  aligned?: boolean;
  className?: string;
}) {
  return (
    <BaseField.Root
      className={cn(
        "gap-x-3 gap-y-1.5 text-sm",
        aligned
          ? "grid grid-cols-[minmax(0,1fr)_9rem] items-center"
          : stacked
            ? "flex flex-col"
            : "flex flex-wrap items-center justify-between",
        className,
      )}
    >
      <span className="flex items-center gap-1">
        {/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI links the label to the control. */}
        <BaseField.Label>{label}</BaseField.Label>
        {info && (
          <InfoTip label={typeof label === "string" ? `About ${label}` : "How this works"}>
            {info}
          </InfoTip>
        )}
      </span>
      {aligned ? <div className="*:w-full">{children}</div> : children}
      {description && (
        <BaseField.Description className="col-span-full basis-full text-muted text-xs">
          {description}
        </BaseField.Description>
      )}
    </BaseField.Root>
  );
}
