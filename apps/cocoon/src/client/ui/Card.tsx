import { type ComponentProps, type ReactNode, useId } from "react";
import { cn } from "./cn";
import { InfoTip } from "./InfoTip";

/** The colour of a card's header tint and icon. */
export type Tone = "accent" | "gold" | "elixir" | "sky" | "danger";

export const toneText: Record<Tone, string> = {
  accent: "text-accent",
  gold: "text-gold",
  elixir: "text-elixir",
  sky: "text-sky",
  danger: "text-danger",
};

const toneTint: Record<Tone, string> = {
  accent: "from-accent/12",
  gold: "from-gold/14",
  elixir: "from-elixir/12",
  sky: "from-sky/12",
  danger: "from-danger/12",
};

interface CardProps extends Omit<ComponentProps<"section">, "title"> {
  title?: ReactNode;
  description?: ReactNode;
  /** How what the card shows works, behind an ⓘ beside the title. */
  info?: ReactNode;
  /** Controls shown at the end of the header row, such as a button. */
  actions?: ReactNode;
  /** An icon before the title, coloured by `tone`. */
  icon?: ReactNode;
  tone?: Tone;
}

/**
 * A titled surface. With a title, the header is a tinted bar above the content and the card is a
 * labelled region for screen readers.
 */
export function Card({
  title,
  description,
  info,
  actions,
  icon,
  tone = "accent",
  className,
  children,
  ...props
}: CardProps) {
  const hasHeader = Boolean(title || actions);
  const titleId = useId();
  return (
    <section
      aria-labelledby={title ? titleId : undefined}
      className={cn(
        "flex flex-col rounded-2xl border border-line bg-surface/85 shadow-card backdrop-blur-sm",
        className,
      )}
      {...props}
    >
      {hasHeader && (
        <header
          className={cn(
            "flex flex-wrap items-start justify-between gap-3 rounded-t-2xl border-line border-b bg-linear-to-r to-transparent px-5 py-3.5",
            toneTint[tone],
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            {icon && (
              <span aria-hidden className={cn("shrink-0 [&_svg]:size-5", toneText[tone])}>
                {icon}
              </span>
            )}
            <div className="flex min-w-0 flex-col gap-0.5">
              {title && (
                <div className="flex items-center gap-1.5">
                  <h2 id={titleId} className="text-game text-xl leading-tight">
                    {title}
                  </h2>
                  {info && (
                    <InfoTip
                      label={typeof title === "string" ? `About ${title}` : "How this works"}
                    >
                      {info}
                    </InfoTip>
                  )}
                </div>
              )}
              {description && <p className="text-muted text-sm">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="flex flex-col gap-4 p-5">{children}</div>
    </section>
  );
}
