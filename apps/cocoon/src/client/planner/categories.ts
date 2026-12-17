import type { Category } from "@cocoon/core";

export const CATEGORY_LABELS: Record<Category, string> = {
  buildings: "Buildings",
  traps: "Traps",
  heroes: "Heroes",
  walls: "Walls",
  research: "Research",
  pets: "Pets",
  equipment: "Equipment",
};

/**
 * Timeline colours, in fixed categorical order (never cycled). The five dark steps pass the
 * palette checks (lightness, chroma, colour-blind separation, contrast) on the card surface.
 */
export const CATEGORY_COLORS: Partial<Record<Category, string>> = {
  buildings: "var(--color-series-1)",
  heroes: "var(--color-series-2)",
  traps: "var(--color-series-3)",
  research: "var(--color-series-4)",
  pets: "var(--color-series-5)",
};
