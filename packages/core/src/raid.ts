/** What a raid weekend says about one member who raided. */
export interface Raider {
  tag: string;
  name: string;
  attacks: number;
  attackLimit: number;
  bonusAttackLimit: number;
  capitalResourcesLooted: number;
}

/**
 * Who raided and how much, best first, and which of the clan's members haven't. Raiders who
 * have since left the clan stay in the list: their loot still counted.
 */
export function raidParticipation<R extends Raider>(
  roster: readonly { tag: string; name: string }[],
  raiders: readonly R[],
) {
  const raided = new Set(raiders.map((r) => r.tag));
  const sorted = raiders.toSorted(
    (a, b) => b.capitalResourcesLooted - a.capitalResourcesLooted || b.attacks - a.attacks,
  );
  const attacks = raiders.reduce((sum, r) => sum + r.attacks, 0);
  const looted = raiders.reduce((sum, r) => sum + r.capitalResourcesLooted, 0);
  return {
    raiders: sorted,
    /** Members who haven't made an attack, in roster order. */
    idle: roster.filter((m) => !raided.has(m.tag)),
    /** Raiders who could still attack: under their limit, with any bonus attack earned. */
    unfinished: sorted.filter((r) => r.attacks < r.attackLimit + r.bonusAttackLimit),
    attacks,
    looted,
  };
}

/**
 * Capitals fully destroyed in a raid log. The API's `raidsCompleted` isn't this: it also counts
 * the raids that fully destroyed the clan's own capital.
 */
export function capitalsDestroyed(
  log: readonly { districtCount: number; districtsDestroyed: number }[],
): number {
  return log.filter((raid) => raid.districtsDestroyed >= raid.districtCount).length;
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * The next raid weekend to start after `now`: raids run from Friday 07:00 UTC to Monday 07:00
 * UTC each week.
 */
export function nextRaidWeekend(now: number): { start: number; end: number } {
  const date = new Date(now);
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  // Days to Friday (5): 0 when today is Friday.
  let start = midnight + ((5 - date.getUTCDay() + 7) % 7) * 24 * HOUR_MS + 7 * HOUR_MS;
  if (start <= now) start += 7 * 24 * HOUR_MS;
  return { start, end: start + 3 * 24 * HOUR_MS };
}
