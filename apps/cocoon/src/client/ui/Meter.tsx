import { Meter as BaseMeter } from "@base-ui/react/meter";
import type { ReactNode } from "react";
import { formatPercent } from "../format";

/** A labelled bar for a share from 0 to 1, read out by screen readers as a percentage. */
export function Meter({ label, value }: { label: ReactNode; value: number }) {
  const percent = Math.max(0, Math.min(1, value)) * 100;
  return (
    <BaseMeter.Root
      value={percent}
      className="grid grid-cols-[6rem_1fr_3rem] items-center gap-3 text-sm"
    >
      {/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI links the label to the meter. */}
      <BaseMeter.Label>{label}</BaseMeter.Label>
      <BaseMeter.Track className="h-2 overflow-hidden rounded-full bg-accent/20">
        <BaseMeter.Indicator className="h-2 rounded-full bg-accent" />
      </BaseMeter.Track>
      <span className="text-right tabular-nums">{formatPercent(value)}</span>
    </BaseMeter.Root>
  );
}
