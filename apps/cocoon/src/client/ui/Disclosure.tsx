import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

/** A surface whose content folds away behind a header button. */
export function Disclosure({
  title,
  summary,
  icon,
  defaultOpen = false,
  className,
  children,
}: {
  title: ReactNode;
  /** A line under the title describing what's inside, shown open or closed. */
  summary?: ReactNode;
  icon?: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Collapsible.Root
      defaultOpen={defaultOpen}
      className={cn(
        "rounded-2xl border border-line bg-surface/85 shadow-card backdrop-blur-sm",
        className,
      )}
    >
      <Collapsible.Trigger className="group flex w-full items-center gap-3 rounded-2xl p-4 text-left hover:bg-surface-2/60">
        {icon && <span className="text-accent [&_svg]:size-5">{icon}</span>}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-game text-lg leading-tight">{title}</span>
          {summary && <span className="truncate text-muted text-sm">{summary}</span>}
        </span>
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 text-muted transition-transform group-data-panel-open:rotate-180"
        />
      </Collapsible.Trigger>
      <Collapsible.Panel className="border-line border-t p-4">{children}</Collapsible.Panel>
    </Collapsible.Root>
  );
}
