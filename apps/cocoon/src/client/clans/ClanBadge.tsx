import { Shield } from "lucide-react";
import { cn } from "../ui/cn";

/** A clan's badge, or a plain shield when the API gives none. Decorative: the name says who. */
export function ClanBadge({
  urls,
  className,
}: {
  urls?: { small?: string | undefined; medium?: string | undefined } | null | undefined;
  className?: string;
}) {
  const src = urls?.small ?? urls?.medium;
  return src ? (
    <img src={src} alt="" className={cn("size-8 shrink-0 object-contain", className)} />
  ) : (
    <Shield aria-hidden className={cn("size-8 shrink-0 text-muted", className)} />
  );
}
