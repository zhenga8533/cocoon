/** The sections of a village's plan, each a tab and a `?view=` value in the URL. */
export const PLAN_VIEWS = ["overview", "track", "timeline", "upgrades", "rush"] as const;
export type PlanView = (typeof PLAN_VIEWS)[number];

export function parsePlanView(value: unknown): PlanView | undefined {
  return PLAN_VIEWS.find((view) => view === value);
}

/** `?village=builder-base` opens a saved village's Builder Base plan; home needs none. */
export const BUILDER_BASE_PARAM = "builder-base";
