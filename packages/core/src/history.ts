import type { WarMemberLike } from "./war";

/** The bits of a recorded war the history helpers read, seen from the clan's side. */
export interface RecordedWarLike {
  state: string;
  attacksPerMember?: number | undefined;
  clan?: { members: readonly WarMemberLike[] } | undefined;
}

/** How one member did across a clan's finished wars. */
export interface MemberWarStats {
  tag: string;
  /** Their name in the most recent war they were in. */
  name: string;
  /** Finished wars they were in. */
  wars: number;
  /** Attacks they had in those wars, and used. */
  available: number;
  attacks: number;
  stars: number;
  threeStars: number;
  /** Total destruction over their attacks, in percent points (divide by `attacks` for the mean). */
  destruction: number;
}

/**
 * Each member's attacks over the finished wars in `wars` (newest first), most stars first. Wars
 * still being fought are left out, so a missed attack is one that can no longer be made.
 */
export function memberWarStats(wars: readonly RecordedWarLike[]): MemberWarStats[] {
  const byTag = new Map<string, MemberWarStats>();
  for (const war of wars) {
    if (war.state !== "warEnded" || !war.clan) continue;
    const allowed = war.attacksPerMember ?? 2;
    for (const member of war.clan.members) {
      const stats = byTag.get(member.tag) ?? {
        tag: member.tag,
        name: member.name,
        wars: 0,
        available: 0,
        attacks: 0,
        stars: 0,
        threeStars: 0,
        destruction: 0,
      };
      const attacks = member.attacks.slice(0, allowed);
      stats.wars += 1;
      stats.available += allowed;
      stats.attacks += attacks.length;
      for (const attack of attacks) {
        stats.stars += attack.stars;
        if (attack.stars === 3) stats.threeStars += 1;
        stats.destruction += attack.destructionPercentage;
      }
      byTag.set(member.tag, stats);
    }
  }
  return [...byTag.values()].sort(
    (a, b) => b.stars - a.stars || b.attacks - a.attacks || a.name.localeCompare(b.name),
  );
}
