import { Popover } from "@base-ui/react/popover";
import { InfoButton, type InfoTipProps } from "./InfoTip";

/** The working `InfoTip`. */
export function InfoPopover({ label, children }: InfoTipProps) {
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={150}
        closeDelay={100}
        render={<InfoButton aria-label={label} />}
      />
      <Popover.Portal>
        <Popover.Positioner className="z-50" sideOffset={6} collisionPadding={12}>
          <Popover.Popup
            aria-label={label}
            className="flex max-w-[min(20rem,var(--available-width))] origin-(--transform-origin) flex-col gap-2 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-fg text-sm shadow-xl outline-none transition-[scale,opacity] duration-100 data-ending-style:scale-95 data-starting-style:scale-95 data-ending-style:opacity-0 data-starting-style:opacity-0"
          >
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
