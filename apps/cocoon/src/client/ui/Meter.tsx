import { Meter as BaseMeter } from "@base-ui/react/meter";
import { Star } from "lucide-react";
import type { ReactNode } from "react";
import { formatPercent } from "../format";
import { cn } from "./cn";

/**
 * A labelled bar for a share from 0 to 1, read out by screen readers as a percentage. A full bar
 * turns gold and says "Max".
 */
export function Meter({ label, value }: { label: ReactNode; value: number }) {
  const share = Math.max(0, Math.min(1, value));
  const maxed = share >= 1;
  return (
    <BaseMeter.Root
      value={share * 100}
      className="grid grid-cols-[6rem_1fr_3.5rem] items-center gap-3 text-sm"
    >
      {/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI links the label to the meter. */}
      <BaseMeter.Label>{label}</BaseMeter.Label>
      <BaseMeter.Track className="h-3 overflow-hidden rounded-full bg-surface-3 shadow-[inset_0_1px_2px_var(--color-edge)]">
        <BaseMeter.Indicator
          className={cn(
            "h-full origin-left rounded-full shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] motion-safe:animate-grow",
            maxed
              ? "bg-linear-to-b from-gold-hi to-gold"
              : "bg-linear-to-b from-accent-hi to-accent",
          )}
        />
      </BaseMeter.Track>
      {maxed ? (
        <span className="inline-flex items-center justify-center gap-0.5 justify-self-end rounded-md bg-linear-to-b from-gold-hi to-gold px-1.5 py-0.5 font-display text-gold-fg text-xs uppercase tracking-wide">
          <Star aria-hidden className="size-3 fill-current" />
          Max
        </span>
      ) : (
        <span className="text-right font-medium tabular-nums">{formatPercent(value)}</span>
      )}
    </BaseMeter.Root>
  );
}
