import { type ReactNode, useState } from "react";
import { useIconUrl } from "../art";
import { cn } from "../ui/cn";

/**
 * A game icon (drawn from the game files, or else from Supercell's Fan Kit), or `fallback` while
 * there's no art for it (art hasn't loaded, the item has none, or the image failed to load). Decorative by default: pass `alt` when
 * the icon carries meaning that isn't written next to it.
 */
export function GameIcon({
  artKey,
  level,
  px = 32,
  alt = "",
  fallback = null,
  className,
}: {
  /** A game-data item key, or `resource-<name>`. */
  artKey: string;
  level?: number;
  /** The icon's size in CSS pixels, so the CDN sends a sharp image that isn't too big. */
  px?: number;
  alt?: string;
  fallback?: ReactNode;
  /** Sizes the icon, e.g. `size-8`. */
  className?: string;
}) {
  const url = useIconUrl(artKey, level, px);
  const [failed, setFailed] = useState<string | null>(null);
  if (!url || failed === url) return fallback;
  return (
    <img
      src={url}
      alt={alt}
      aria-hidden={alt ? undefined : true}
      loading="lazy"
      // Page URLs hold player tags; the Fan Kit CDN doesn't need them.
      referrerPolicy="no-referrer"
      decoding="async"
      draggable={false}
      onError={() => setFailed(url)}
      className={cn("shrink-0 object-contain drop-shadow-[0_2px_1px_rgb(0_0_0/0.3)]", className)}
    />
  );
}
