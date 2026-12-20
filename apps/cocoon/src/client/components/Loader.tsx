import { cn } from "../ui/cn";

/**
 * Cocoon's mark bobbing above a line of text: what a page shows while its code or data loads.
 * Read out once as a status.
 */
export function Loader({ label = "Loading…", className }: { label?: string; className?: string }) {
  return (
    <div
      role="status"
      className={cn("flex flex-col items-center justify-center gap-3 py-16 text-muted", className)}
    >
      <img
        src="/favicon.svg"
        alt=""
        width={56}
        height={56}
        className="size-14 motion-safe:animate-bob"
      />
      <span className="text-sm">{label}</span>
    </div>
  );
}
