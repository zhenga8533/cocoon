/** The calculators on the Tools page, each a tab and a `?view=` value in the URL. */
export const TOOL_VIEWS = ["army", "spells", "walls", "loot"] as const;
export type ToolView = (typeof TOOL_VIEWS)[number];

export function parseToolView(value: unknown): ToolView | undefined {
  return TOOL_VIEWS.find((view) => view === value);
}

/** What the Tools page keeps in its URL, so a calculation can be shared. */
export interface ToolsSearch {
  view?: ToolView;
  /** Town Hall level. */
  th?: number;
  /** The army builder's army, in the game's army link format. */
  army?: string;
  /** The army builder's Clan Castle, in the same format. */
  cc?: string;
}

const ARMY_CODE = /^[usx\d-]{1,500}$/;

export function parseToolsSearch(search: Record<string, unknown>): ToolsSearch {
  const view = parseToolView(search.view);
  const th = Number(search.th);
  const code = (value: unknown) =>
    typeof value === "string" && ARMY_CODE.test(value) ? value : undefined;
  const army = code(search.army);
  const cc = code(search.cc);
  return {
    ...(view && view !== TOOL_VIEWS[0] ? { view } : {}),
    ...(Number.isInteger(th) && th >= 1 && th <= 99 ? { th } : {}),
    ...(army ? { army } : {}),
    ...(cc ? { cc } : {}),
  };
}
