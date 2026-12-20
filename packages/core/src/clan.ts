/** The bits of a clan member the clan helpers read. */
export interface ClanMemberLike {
  townHallLevel?: number | undefined;
  donations: number;
  donationsReceived: number;
}

export interface TownHallCount {
  townHall: number;
  count: number;
}

/** How many members are at each Town Hall, highest first. Members with no Town Hall are left out. */
export function townHallMix(members: readonly ClanMemberLike[]): TownHallCount[] {
  const counts = new Map<number, number>();
  for (const { townHallLevel } of members) {
    if (townHallLevel) counts.set(townHallLevel, (counts.get(townHallLevel) ?? 0) + 1);
  }
  return [...counts]
    .map(([townHall, count]) => ({ townHall, count }))
    .sort((a, b) => b.townHall - a.townHall);
}

/** The clan's season totals: troops given and received, and the mean Town Hall. */
export function clanTotals(members: readonly ClanMemberLike[]) {
  const withTownHall = members.filter((m) => m.townHallLevel);
  return {
    donations: members.reduce((sum, m) => sum + m.donations, 0),
    donationsReceived: members.reduce((sum, m) => sum + m.donationsReceived, 0),
    averageTownHall: withTownHall.length
      ? withTownHall.reduce((sum, m) => sum + (m.townHallLevel ?? 0), 0) / withTownHall.length
      : undefined,
  };
}
