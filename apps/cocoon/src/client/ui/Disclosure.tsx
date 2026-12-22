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
  plain = false,
  level = 2,
  className,
  children,
}: {
  title: ReactNode;
  /** A line under the title describing what's inside, shown open or closed. */
  summary?: ReactNode;
  icon?: ReactNode;
  defaultOpen?: boolean;
  /** Without its own surface: a fold inside a card rather than a card of its own. */
  plain?: boolean;
  /** The heading level of the title; a plain fold has none. */
  level?: 2 | 3;
  className?: string;
  children: ReactNode;
}) {
  const Heading = plain ? "div" : (`h${level}` as const);
  return (
    <Collapsible.Root
      defaultOpen={defaultOpen}
      className={cn(
        plain
          ? "rounded-xl border border-line"
          : "rounded-2xl border border-line bg-surface/85 shadow-card backdrop-blur-sm",
        className,
      )}
    >
      <Heading>
        <Collapsible.Trigger
          className={cn(
            "group flex w-full items-center gap-3 text-left hover:bg-surface-2/60",
            plain ? "rounded-xl px-3 py-2" : "rounded-2xl p-4",
          )}
        >
          {icon && <span className="text-accent [&_svg]:size-5">{icon}</span>}
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={plain ? "font-medium text-sm" : "text-game text-lg leading-tight"}>
              {title}
            </span>
            {summary && (
              <span className={cn("truncate text-muted", plain ? "text-xs" : "text-sm")}>
                {summary}
              </span>
            )}
          </span>
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 text-muted transition-transform group-data-panel-open:rotate-180"
          />
        </Collapsible.Trigger>
      </Heading>
      <Collapsible.Panel className={cn("border-line border-t", plain ? "p-3" : "p-4")}>
        {children}
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
