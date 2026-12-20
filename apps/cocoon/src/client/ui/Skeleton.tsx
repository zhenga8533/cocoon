import { cn } from "./cn";

/** A placeholder block for content that is loading. Size it with classes, e.g. `h-6 w-32`. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("block rounded-lg bg-surface-3/80 motion-safe:animate-pulse", className)}
    />
  );
}
