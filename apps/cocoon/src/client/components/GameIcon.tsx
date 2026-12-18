import { type ReactNode, useState } from "react";
import { useIconUrl } from "../art";
import { cn } from "../ui/cn";

/**
 * A game icon from the art pipeline, or `fallback` while there's no art for it (no manifest, no
 * art for this item, or the image failed to load). Decorative by default: pass `alt` when the
 * icon carries meaning that isn't written next to it.
 */
export function GameIcon({
  artKey,
  level,
  alt = "",
  fallback = null,
  className,
}: {
  /** A game-data item key, or `resource-<name>`. */
  artKey: string;
  level?: number;
  alt?: string;
  fallback?: ReactNode;
  /** Sizes the icon, e.g. `size-8`. */
  className?: string;
}) {
  const url = useIconUrl(artKey, level);
  const [failed, setFailed] = useState<string | null>(null);
  if (!url || failed === url) return fallback;
  return (
    <img
      src={url}
      alt={alt}
      aria-hidden={alt ? undefined : true}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(url)}
      className={cn("shrink-0 object-contain drop-shadow-[0_2px_1px_rgb(0_0_0/0.3)]", className)}
    />
  );
}
