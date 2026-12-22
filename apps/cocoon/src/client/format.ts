import type { Resource } from "@cocoon/game-data";

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("en");

/** 1,284 / 12.9K / 4.2M: full below ten thousand, compact above. */
export const formatAmount = (n: number) => (n < 10_000 ? whole.format(n) : compact.format(n));

/** 12,900,000: every digit, for totals a player compares against their storages. */
export const formatWhole = (n: number) => whole.format(n);

export const formatPercent = (ratio: number) => `${Math.floor(ratio * 100)}%`;

export const RESOURCE_LABELS: Record<Resource, string> = {
  gold: "Gold",
  elixir: "Elixir",
  darkElixir: "Dark elixir",
  gems: "Gems",
  builderGold: "Builder gold",
  builderElixir: "Builder elixir",
  shinyOre: "Shiny ore",
  glowyOre: "Glowy ore",
  starryOre: "Starry ore",
};

export const RESOURCE_ORDER: readonly Resource[] = [
  "gold",
  "elixir",
  "darkElixir",
  "shinyOre",
  "glowyOre",
  "starryOre",
  "gems",
  "builderGold",
  "builderElixir",
];

/** A clan member's rank, as the game names it (the API calls Elders "admin"). */
export const ROLE_LABELS: Record<string, string> = {
  member: "Member",
  admin: "Elder",
  coLeader: "Co-leader",
  leader: "Leader",
};

/** Resources any one of which pays, in words: "gold or elixir". */
export const resourcesOr = (resources: readonly Resource[]) =>
  resources.map((resource) => RESOURCE_LABELS[resource].toLowerCase()).join(" or ");
