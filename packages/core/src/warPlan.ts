/** A member of our side, with the attacks they've made. */
export interface PlanAttacker {
  tag: string;
  name: string;
  townhallLevel: number;
  mapPosition: number;
  attacks: readonly { defenderTag: string; stars: number }[];
}

/** A base on the other side, with the most stars our side has won on it so far. */
export interface PlanBase {
  tag: string;
  name: string;
  townhallLevel: number;
  mapPosition: number;
  stars: number;
}

/** One suggested attack: who hits which base, the stars it should get and how many are new. */
export interface PlannedAttack {
  attacker: PlanAttacker;
  target: PlanBase;
  expected: number;
  gain: number;
}

/**
 * Stars an attack usually gets, by the attacker's Town Hall level minus the defender's. A rule of
 * thumb (hitting down is a near-sure three, a level up is a fight for two), not game data: Town
 * Hall levels are all the war API says about a base's strength.
 */
export function expectedStars(attackerHall: number, defenderHall: number): number {
  const difference = attackerHall - defenderHall;
  if (difference >= 2) return 3;
  if (difference === 1) return 2.9;
  if (difference === 0) return 2.4;
  if (difference === -1) return 1.6;
  return 1;
}

/**
 * Assigns `weights[row][column]` rows to columns, at most one each, for the largest total weight
 * (the Hungarian method). Returns each row's column, or -1. Weights must be finite.
 */
export function bestAssignment(weights: readonly (readonly number[])[]): number[] {
  const rows = weights.length;
  const columns = Math.max(0, ...weights.map((row) => row.length));
  const n = Math.max(rows, columns);
  if (n === 0) return [];
  // Minimise cost = -weight over a square matrix padded with zeros; indices from 1, as usual.
  const cost = (i: number, j: number) => -(weights[i - 1]?.[j - 1] ?? 0);
  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(n + 1).fill(0);
  const match = new Array<number>(n + 1).fill(0); // match[column] = row
  const way = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    match[0] = i;
    let j0 = 0;
    const minv = new Array<number>(n + 1).fill(Infinity);
    const used = new Array<boolean>(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = match[j0] as number;
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const reduced = cost(i0, j) - (u[i0] as number) - (v[j] as number);
        if (reduced < (minv[j] as number)) {
          minv[j] = reduced;
          way[j] = j0;
        }
        if ((minv[j] as number) < delta) {
          delta = minv[j] as number;
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[match[j] as number] = (u[match[j] as number] as number) + delta;
          v[j] = (v[j] as number) - delta;
        } else minv[j] = (minv[j] as number) - delta;
      }
      j0 = j1;
    } while (match[j0] !== 0);
    do {
      const j1 = way[j0] as number;
      match[j0] = match[j1] as number;
      j0 = j1;
    } while (j0 !== 0);
  }
  const result = new Array<number>(rows).fill(-1);
  for (let j = 1; j <= columns; j++) {
    const row = match[j] as number;
    if (row >= 1 && row <= rows) result[row - 1] = j - 1;
  }
  return result;
}

/** Breaks ties between equally good targets towards the attacker's own place on the map. */
const MIRROR_TIEBREAK = 1e-4;

/**
 * Each attacker with an attack left gets a next target, one attacker per base, for the most new
 * stars in total: a base's stars only count above what our side already has on it. Nobody is sent
 * to a base they've attacked (the game allows one attack per base each), and an attacker with
 * nothing to gain anywhere is left free, for clean-up once results come in.
 */
export function planNextAttacks(options: {
  attackers: readonly PlanAttacker[];
  bases: readonly PlanBase[];
  attacksPerMember: number;
}): { attacks: PlannedAttack[]; free: PlanAttacker[] } {
  const attackers = options.attackers
    .filter((a) => a.attacks.length < options.attacksPerMember)
    .toSorted((a, b) => a.mapPosition - b.mapPosition);
  const bases = options.bases.toSorted((a, b) => a.mapPosition - b.mapPosition);
  const gainOf = (attacker: PlanAttacker, base: PlanBase) => {
    if (attacker.attacks.some((attack) => attack.defenderTag === base.tag)) return 0;
    const expected = expectedStars(attacker.townhallLevel, base.townhallLevel);
    return Math.max(0, expected - base.stars);
  };
  const weights = attackers.map((attacker) =>
    bases.map((base) => {
      const gain = gainOf(attacker, base);
      if (gain <= 0) return 0;
      return gain - MIRROR_TIEBREAK * Math.abs(attacker.mapPosition - base.mapPosition);
    }),
  );
  const assigned = bestAssignment(weights);
  const attacks: PlannedAttack[] = [];
  const free: PlanAttacker[] = [];
  for (const [i, attacker] of attackers.entries()) {
    const target = bases[assigned[i] ?? -1];
    const gain = target ? gainOf(attacker, target) : 0;
    if (!target || gain <= 0) {
      free.push(attacker);
      continue;
    }
    const expected = expectedStars(attacker.townhallLevel, target.townhallLevel);
    attacks.push({ attacker, target, expected, gain });
  }
  return { attacks, free };
}
