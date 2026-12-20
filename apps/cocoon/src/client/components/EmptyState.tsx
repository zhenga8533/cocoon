import type { ReactNode } from "react";
import { cn } from "../ui/cn";

/**
 * A whole-page message with a way onward: not found, nothing saved yet, something broke. The
 * picture defaults to Cocoon's mark, tilted.
 */
export function EmptyState({
  title,
  eyebrow,
  picture,
  children,
  actions,
  className,
}: {
  title: ReactNode;
  /** Big text above the title, such as "404". */
  eyebrow?: ReactNode;
  picture?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "flex flex-col items-center gap-4 rounded-2xl border border-line bg-surface/85 px-6 py-12 text-center shadow-card backdrop-blur-sm sm:py-16",
        className,
      )}
    >
      {picture ?? (
        <img
          src="/favicon.svg"
          alt=""
          width={80}
          height={80}
          className="size-20 rotate-[-12deg] motion-safe:animate-float [--float-tilt:-12deg]"
        />
      )}
      {eyebrow && (
        <p className="bg-linear-to-b from-gold-text to-gold-text-2 bg-clip-text font-display text-7xl text-transparent leading-none">
          {eyebrow}
        </p>
      )}
      <h1 className="text-3xl text-game sm:text-4xl">{title}</h1>
      {children && <div className="max-w-prose text-muted">{children}</div>}
      {actions && <div className="flex flex-wrap justify-center gap-2 pt-2">{actions}</div>}
    </section>
  );
}
