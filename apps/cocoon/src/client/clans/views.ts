/** The sections of a clan's page, each a tab and a `?view=` value in the URL. */
export const CLAN_VIEWS = ["members", "activity", "wars", "league", "raids", "history"] as const;
export type ClanView = (typeof CLAN_VIEWS)[number];

export function parseClanView(value: unknown): ClanView | undefined {
  return CLAN_VIEWS.find((view) => view === value);
}
