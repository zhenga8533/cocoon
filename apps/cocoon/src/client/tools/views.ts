import { BUILDER_BASE_PARAM } from "../planner/views";

/** The calculators on the Tools page, each a tab and a `?view=` value in the URL. */
export const TOOL_VIEWS = [
  "army",
  "spells",
  "walls",
  "loot",
  "gems",
  "equipment",
  "layouts",
] as const;
export type ToolView = (typeof TOOL_VIEWS)[number];

export function parseToolView(value: unknown): ToolView | undefined {
  return TOOL_VIEWS.find((view) => view === value);
}

/** What the Tools page keeps in its URL, so a calculation can be shared. */
export interface ToolsSearch {
  view?: ToolView;
  /** Town Hall level, when it isn't the picked village's own. */
  th?: number;
  /** The Builder Base rather than the home village, for walls and layouts. */
  village?: typeof BUILDER_BASE_PARAM;
  /** The loot calculator's clan war side, for a base of this Town Hall. */
  war?: number;
  /** The army builder's army, in the game's army link format. */
  army?: string;
  /** The army builder's Clan Castle, in the same format. */
  cc?: string;
  /** The saved layout open in the layout editor. */
  layout?: string;
  /** A shared layout, as a layout code. */
  share?: string;
}

const ARMY_CODE = /^[usx\d-]{1,500}$/;
const LAYOUT_ID = /^[\w-]{1,40}$/;
const LAYOUT_CODE = /^[\w-]{1,8000}$/;

export function parseToolsSearch(search: Record<string, unknown>): ToolsSearch {
  const view = parseToolView(search.view);
  const th = Number(search.th);
  const war = Number(search.war);
  const code = (value: unknown) =>
    typeof value === "string" && ARMY_CODE.test(value) ? value : undefined;
  const army = code(search.army);
  const cc = code(search.cc);
  const layout =
    typeof search.layout === "string" && LAYOUT_ID.test(search.layout) ? search.layout : undefined;
  const share =
    typeof search.share === "string" && LAYOUT_CODE.test(search.share) ? search.share : undefined;
  return {
    ...(view && view !== TOOL_VIEWS[0] ? { view } : {}),
    ...(Number.isInteger(th) && th >= 1 && th <= 99 ? { th } : {}),
    ...(Number.isInteger(war) && war >= 1 && war <= 99 ? { war } : {}),
    ...(search.village === BUILDER_BASE_PARAM ? { village: BUILDER_BASE_PARAM } : {}),
    ...(army ? { army } : {}),
    ...(cc ? { cc } : {}),
    ...(layout ? { layout } : {}),
    ...(share ? { share } : {}),
  };
}
