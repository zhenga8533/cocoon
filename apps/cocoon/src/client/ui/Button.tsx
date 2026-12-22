import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "./cn";

/** Button looks, shared with links that should look like buttons (see `buttonVariants`). */
export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-[filter,background-color,color,translate,box-shadow] duration-100 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Raised like a game button: it sits on its edge and presses down.
        primary:
          "bg-linear-to-b from-accent-hi to-accent font-display font-normal text-accent-fg tracking-wide shadow-[0_3px_0_var(--color-accent-edge),inset_0_1px_0_rgb(255_255_255/0.3)] hover:brightness-110 active:translate-y-[2px] active:shadow-[0_1px_0_var(--color-accent-edge),inset_0_1px_0_rgb(255_255_255/0.3)]",
        secondary:
          "border border-line bg-surface-2 text-fg shadow-[0_2px_0_var(--color-edge)] hover:bg-surface-3 active:translate-y-px active:shadow-[0_1px_0_var(--color-edge)]",
        ghost: "text-muted hover:bg-surface-2 hover:text-fg",
        danger:
          "bg-danger text-danger-fg shadow-[0_3px_0_var(--color-edge)] hover:brightness-110 active:translate-y-[2px] active:shadow-[0_1px_0_var(--color-edge)]",
        link: "px-0 text-muted underline underline-offset-4 hover:text-fg",
      },
      size: {
        sm: "h-8 px-3 text-sm",
        md: "h-10 px-4 text-sm",
        icon: "size-8",
      },
    },
    compoundVariants: [{ variant: "link", className: "h-auto min-h-6 px-0" }],
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  );
}
