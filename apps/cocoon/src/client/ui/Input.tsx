import { Input as BaseInput } from "@base-ui/react/input";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export const controlClass =
  "h-10 rounded-lg border border-line bg-surface-2 px-3 text-fg placeholder:text-muted data-disabled:opacity-50 aria-invalid:border-danger";

export function Input({ className, ...props }: ComponentProps<typeof BaseInput>) {
  return <BaseInput className={cn(controlClass, "w-full", className)} {...props} />;
}
