/** The bits of a war member the war helpers read. */
export interface WarMemberLike {
  tag: string;
  name: string;
  mapPosition: number;
  attacks: readonly { stars: number; destructionPercentage: number }[];
}

/**
 * A time from the official API, such as "20261220T120000.000Z", in milliseconds since 1970.
 * Undefined when it isn't in that form.
 */
export function parseApiTime(value: string | undefined): number | undefined {
  const match = value?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(?:\.(\d{3}))?Z$/);
  if (!match) return undefined;
  const [, y, mo, d, h, mi, s, ms] = match.map(Number) as number[];
  return Date.UTC(y ?? 0, (mo ?? 1) - 1, d ?? 1, h ?? 0, mi ?? 0, s ?? 0, ms || 0);
}

/** How a side's war is going: attacks used of those it has, and who still has some left. */
export function warAttacks(members: readonly WarMemberLike[], attacksPerMember: number) {
  const used = members.reduce((sum, m) => sum + Math.min(m.attacks.length, attacksPerMember), 0);
  return {
    used,
    total: members.length * attacksPerMember,
    /** Members with attacks left, by their place on the war map. */
    remaining: members
      .filter((m) => m.attacks.length < attacksPerMember)
      .map((m) => ({ ...m, left: attacksPerMember - m.attacks.length }))
      .sort((a, b) => a.mapPosition - b.mapPosition),
  };
}

/** Wins, losses and draws in a war log. League rounds have no result and count apart. */
export function warRecord(entries: readonly { result?: string | null | undefined }[]) {
  const record = { wins: 0, losses: 0, ties: 0, league: 0 };
  for (const { result } of entries) {
    if (result === "win") record.wins++;
    else if (result === "lose") record.losses++;
    else if (result === "tie") record.ties++;
    else record.league++;
  }
  return record;
}

/** Who is ahead: more stars wins, and destruction breaks a tie in stars. */
export function warOutcome(
  clan: { stars: number; destructionPercentage: number },
  opponent: { stars: number; destructionPercentage: number },
): "win" | "lose" | "tie" {
  const diff =
    clan.stars - opponent.stars || clan.destructionPercentage - opponent.destructionPercentage;
  return diff > 0 ? "win" : diff < 0 ? "lose" : "tie";
}

/** The war seen from `tag`'s side: its clan as `clan`, whichever side the API put it on. */
export function orientWar<
  W extends { clan?: C | undefined; opponent?: C | undefined },
  C extends { tag?: string | undefined },
>(war: W, tag: string): W {
  return war.opponent?.tag === tag ? { ...war, clan: war.opponent, opponent: war.clan } : war;
}

/** One member's part in a war: attacks made of those allowed, and stars won. Null if not in it. */
export function memberWarStatus(
  members: readonly WarMemberLike[],
  tag: string,
  attacksPerMember: number,
): { attacks: number; allowed: number; stars: number } | null {
  const member = members.find((m) => m.tag === tag);
  if (!member) return null;
  const attacks = member.attacks.slice(0, attacksPerMember);
  return {
    attacks: attacks.length,
    allowed: attacksPerMember,
    stars: attacks.reduce((sum, a) => sum + a.stars, 0),
  };
}
