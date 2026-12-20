/**
 * Clan activity from repeated looks at a member: counters that only grow while a player plays,
 * so a rise means they played since the last look.
 */

/** What Cocoon reads about a member, from the clan's member list or their profile. */
export interface ActivityCounters {
  /** Troops, spells and sieges donated this season; reset when the season ends. */
  donations?: number | undefined;
  donationsReceived?: number | undefined;
  builderBaseTrophies?: number | undefined;
  expLevel?: number | undefined;
  /** Multiplayer attacks won this season; reset with the season. */
  attackWins?: number | undefined;
  warStars?: number | undefined;
  /** Clan Games points over the player's whole career (the Games Champion achievement). */
  gamesPoints?: number | undefined;
  /** Capital Gold contributed over the player's whole career. */
  capitalContributions?: number | undefined;
  /** Every hero, troop, spell and equipment level added up: it rises with each upgrade. */
  upgrades?: number | undefined;
}

export const COUNTER_KEYS = [
  "donations",
  "donationsReceived",
  "builderBaseTrophies",
  "expLevel",
  "attackWins",
  "warStars",
  "gamesPoints",
  "capitalContributions",
  "upgrades",
] as const satisfies readonly (keyof ActivityCounters)[];

/** The bits of a clan's member list entry that count. */
export interface ClanMemberCountersLike {
  donations: number;
  donationsReceived: number;
  builderBaseTrophies?: number | undefined;
  expLevel: number;
}

/** The bits of a player profile that count. */
export interface PlayerCountersLike {
  donations?: number | undefined;
  donationsReceived?: number | undefined;
  builderBaseTrophies?: number | undefined;
  expLevel: number;
  attackWins?: number | undefined;
  warStars?: number | undefined;
  clanCapitalContributions?: number | undefined;
  achievements: readonly { name: string; value: number }[];
  heroes: readonly { level: number }[];
  heroEquipment: readonly { level: number }[];
  troops: readonly { level: number }[];
  spells: readonly { level: number }[];
}

export const GAMES_ACHIEVEMENT = "Games Champion";

export function memberCounters(member: ClanMemberCountersLike): ActivityCounters {
  return defined({
    donations: member.donations,
    donationsReceived: member.donationsReceived,
    builderBaseTrophies: member.builderBaseTrophies,
    expLevel: member.expLevel,
  });
}

export function playerCounters(player: PlayerCountersLike): ActivityCounters {
  const levels = (items: readonly { level: number }[]) =>
    items.reduce((sum, item) => sum + item.level, 0);
  return defined({
    donations: player.donations,
    donationsReceived: player.donationsReceived,
    builderBaseTrophies: player.builderBaseTrophies,
    expLevel: player.expLevel,
    attackWins: player.attackWins,
    warStars: player.warStars,
    gamesPoints: player.achievements.find((a) => a.name === GAMES_ACHIEVEMENT)?.value,
    capitalContributions: player.clanCapitalContributions,
    upgrades:
      levels(player.heroes) +
      levels(player.heroEquipment) +
      levels(player.troops) +
      levels(player.spells),
  });
}

/** `after` laid over `before`: what's known about a member after a new look. */
export function mergeCounters(before: ActivityCounters, after: ActivityCounters): ActivityCounters {
  return { ...before, ...defined(after) };
}

/**
 * Whether the member played between two looks: some counter rose. A fall is a season ending,
 * not play, and trophies are left out because defences move them while the player is away.
 */
export function playedBetween(before: ActivityCounters, after: ActivityCounters): boolean {
  return COUNTER_KEYS.some((key) => {
    const a = before[key];
    const b = after[key];
    return a !== undefined && b !== undefined && b > a;
  });
}

/** A member's counters as last seen on one day ("2026-12-20", UTC). */
export interface ActivityDay {
  day: string;
  counters: ActivityCounters;
}

export interface DonationSeason {
  /** The first and last day seen in the season. */
  from: string;
  to: string;
  donations: number;
  received: number;
}

/**
 * A member's donation seasons, oldest first, from their days (oldest first). Donations reset when
 * a season ends, so a fall starts a new one; each season counts the most seen in it.
 */
export function donationSeasons(days: readonly ActivityDay[]): DonationSeason[] {
  const seasons: DonationSeason[] = [];
  let current: DonationSeason | undefined;
  for (const { day, counters } of days) {
    const { donations, donationsReceived: received } = counters;
    if (donations === undefined || received === undefined) continue;
    if (!current || donations < current.donations || received < current.received) {
      current = { from: day, to: day, donations, received };
      seasons.push(current);
    } else {
      current.to = day;
      current.donations = donations;
      current.received = received;
    }
  }
  return seasons;
}

/** Clan Games run from the 22nd at 08:00 UTC to the 28th at 08:00 UTC each month. */
export function clanGamesWindow(month: string): { start: number; end: number } {
  const [year, index] = monthParts(month);
  return { start: Date.UTC(year, index, 22, 8), end: Date.UTC(year, index, 28, 8) };
}

/** The latest Clan Games to have started by `now`, and whether they're still on. */
export function latestClanGames(now: number): { month: string; running: boolean } {
  const date = new Date(now);
  let month = monthKey(date.getUTCFullYear(), date.getUTCMonth());
  if (now < clanGamesWindow(month).start) {
    month = monthKey(date.getUTCFullYear(), date.getUTCMonth() - 1);
  }
  return { month, running: now < clanGamesWindow(month).end };
}

/**
 * The points a member scored in one month's Clan Games: their career points at the end (or as
 * last seen) less those on the last day seen before the games began. Null without a look from
 * before the games, or since they began.
 */
export function clanGamesPoints(days: readonly ActivityDay[], month: string): number | null {
  const [year, index] = monthParts(month);
  const startDay = `${month}-22`;
  const nextStart = `${monthKey(year, index + 1)}-22`;
  const before = lastWith(days, "gamesPoints", (day) => day < startDay);
  const after = lastWith(days, "gamesPoints", (day) => day >= startDay && day < nextStart);
  if (before === undefined || after === undefined) return null;
  return Math.max(0, after - before);
}

/**
 * How much a career counter grew from `fromDay` to the last look: measured from the last day seen
 * on or before `fromDay`, or else the first day seen, which `from` names.
 */
export function counterGain(
  days: readonly ActivityDay[],
  key: keyof ActivityCounters,
  fromDay: string,
): { gain: number; from: string } | null {
  const seen = days.filter((d) => d.counters[key] !== undefined);
  const latest = seen.at(-1);
  if (!latest) return null;
  const base = seen.findLast((d) => d.day <= fromDay) ?? seen[0];
  if (!base) return null;
  return {
    gain: Math.max(0, (latest.counters[key] ?? 0) - (base.counters[key] ?? 0)),
    from: base.day,
  };
}

/** "2026-12-20" for a time. */
export const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function lastWith(
  days: readonly ActivityDay[],
  key: keyof ActivityCounters,
  test: (day: string) => boolean,
): number | undefined {
  return days.findLast((d) => test(d.day) && d.counters[key] !== undefined)?.counters[key];
}

function monthParts(month: string): [number, number] {
  const [year, number] = month.split("-").map(Number);
  return [year ?? 1970, (number ?? 1) - 1];
}

function monthKey(year: number, index: number) {
  const date = new Date(Date.UTC(year, index, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function defined(counters: ActivityCounters): ActivityCounters {
  return Object.fromEntries(
    Object.entries(counters).filter(([, value]) => value !== undefined),
  ) as ActivityCounters;
}
