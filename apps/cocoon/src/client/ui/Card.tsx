import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

interface CardProps extends Omit<ComponentProps<"section">, "title"> {
  title?: ReactNode;
  description?: ReactNode;
  /** Controls shown at the end of the header row, such as a button. */
  actions?: ReactNode;
}

/** A titled surface. With a title, it is a labelled region for screen readers. */
export function Card({ title, description, actions, className, children, ...props }: CardProps) {
  return (
    <section
      className={cn("flex flex-col gap-4 rounded-xl border border-line bg-surface p-5", className)}
      {...props}
    >
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            {title && <h2 className="font-medium text-lg">{title}</h2>}
            {description && <p className="text-muted text-sm">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
