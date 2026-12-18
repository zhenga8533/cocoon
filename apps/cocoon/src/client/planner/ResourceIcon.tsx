import { resourceArtKey } from "@cocoon/assets";
import type { Resource } from "@cocoon/game-data";
import { GameIcon } from "../components/GameIcon";
import { cn } from "../ui/cn";

const COLOURS: Record<Resource, string> = {
  gold: "bg-gold",
  elixir: "bg-elixir",
  darkElixir: "bg-dark-elixir",
  gems: "bg-series-3",
  builderGold: "bg-gold",
  builderElixir: "bg-elixir",
  shinyOre: "bg-shiny-ore",
  glowyOre: "bg-glowy-ore",
  starryOre: "bg-starry-ore",
};

// Ores are gems; the rest are drops of liquid (gold is a coin).
const SHAPES: Record<Resource, string> = {
  gold: "rounded-full",
  builderGold: "rounded-full",
  elixir: "rounded-[50%_50%_50%_0] -rotate-45",
  builderElixir: "rounded-[50%_50%_50%_0] -rotate-45",
  darkElixir: "rounded-[50%_50%_50%_0] -rotate-45",
  gems: "rotate-45 rounded-[2px]",
  shinyOre: "rotate-45 rounded-[2px]",
  glowyOre: "rotate-45 rounded-[2px]",
  starryOre: "rotate-45 rounded-[2px]",
};

// These Fan Kit icons leave most of their square empty; scaled up, they match the ores.
const PADDED = new Set<Resource>(["gold", "elixir", "darkElixir"]);

/**
 * A resource's icon, or a small glossy marker in its colour until there's art for it. Decorative:
 * the resource's name is always next to it.
 */
export function ResourceIcon({ resource, className }: { resource: Resource; className?: string }) {
  return (
    <GameIcon
      artKey={resourceArtKey(resource)}
      className={cn("size-4", PADDED.has(resource) && "scale-175", className)}
      fallback={<Marker resource={resource} className={className} />}
    />
  );
}

function Marker({ resource, className }: { resource: Resource; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-3 shrink-0 shadow-[inset_0_1px_1px_rgb(255_255_255/0.6),0_1px_1px_rgb(0_0_0/0.25)]",
        COLOURS[resource],
        SHAPES[resource],
        className,
      )}
    />
  );
}
