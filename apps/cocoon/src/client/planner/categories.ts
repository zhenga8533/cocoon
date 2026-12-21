import type { Category } from "@cocoon/core";

export const CATEGORY_LABELS: Record<Category, string> = {
  buildings: "Buildings",
  traps: "Traps",
  heroes: "Heroes",
  guardians: "Guardians",
  walls: "Walls",
  research: "Research",
  pets: "Pets",
  equipment: "Equipment",
};

/**
 * Timeline colours, in fixed categorical order (never cycled). The six slots pass the palette
 * checks (lightness, chroma, colour-blind separation) in both modes; the light steps need the
 * labels and table view, since four sit below 3:1 on the white card.
 */
export const CATEGORY_COLORS: Partial<Record<Category, string>> = {
  buildings: "var(--color-series-1)",
  heroes: "var(--color-series-2)",
  traps: "var(--color-series-3)",
  research: "var(--color-series-4)",
  pets: "var(--color-series-5)",
  guardians: "var(--color-series-6)",
};
