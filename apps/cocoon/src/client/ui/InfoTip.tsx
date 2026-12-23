import { Info } from "lucide-react";
import { type ComponentProps, lazy, type ReactNode, Suspense } from "react";
import { cn } from "./cn";

export interface InfoTipProps {
  /** What it's about, for screen readers: "About income". */
  label: string;
  children: ReactNode;
}

/** The ⓘ itself, with a tap area larger than it looks. */
export function InfoButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "relative inline-flex size-6 shrink-0 items-center justify-center rounded-full align-middle text-muted after:absolute after:-inset-2 hover:text-fg data-popup-open:text-fg [&_svg]:size-4",
        className,
      )}
      {...props}
    >
      <Info aria-hidden />
    </button>
  );
}

const InfoPopover = lazy(() =>
  import("./InfoPopover").then(
    (m) => ({ default: m.InfoPopover }),
    // Without its popup, the text itself is better than a button that does nothing.
    () => ({
      default: ({ children }: InfoTipProps) => (
        <span className="font-normal text-muted text-xs normal-case">{children}</span>
      ),
    }),
  ),
);

/**
 * An ⓘ that shows how something works when it's hovered, tapped or pressed. For background only:
 * what someone needs in order to act, or a reason something is missing, stays on the page.
 * Its popup code is large, so it loads after the page shows.
 */
export function InfoTip(props: InfoTipProps) {
  return (
    <Suspense fallback={<InfoButton aria-label={props.label} />}>
      <InfoPopover {...props} />
    </Suspense>
  );
}
