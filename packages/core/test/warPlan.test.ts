import { describe, expect, it } from "vitest";
import {
  bestAssignment,
  expectedStars,
  type PlanAttacker,
  type PlanBase,
  planNextAttacks,
} from "../src/warPlan";

const attacker = (
  position: number,
  hall: number,
  attacks: PlanAttacker["attacks"] = [],
): PlanAttacker => ({
  tag: `#A${position}`,
  name: `Attacker ${position}`,
  townhallLevel: hall,
  mapPosition: position,
  attacks,
});
const base = (position: number, hall: number, stars = 0): PlanBase => ({
  tag: `#B${position}`,
  name: `Base ${position}`,
  townhallLevel: hall,
  mapPosition: position,
  stars,
});
const targets = (plan: ReturnType<typeof planNextAttacks>) =>
  Object.fromEntries(plan.attacks.map((a) => [a.attacker.mapPosition, a.target.mapPosition]));

describe("expectedStars", () => {
  it("falls as the defender's Town Hall rises", () => {
    expect(expectedStars(17, 15)).toBe(3);
    expect(expectedStars(16, 15)).toBeGreaterThan(expectedStars(16, 16));
    expect(expectedStars(16, 16)).toBeGreaterThan(expectedStars(16, 17));
    expect(expectedStars(14, 17)).toBe(1);
  });
});

describe("bestAssignment", () => {
  it("finds the largest total, where picking the best pair first wouldn't", () => {
    // Taking 3 first leaves 1 (4 in all); 2.4 + 2.4 is better.
    expect(
      bestAssignment([
        [2.4, 3],
        [1, 2.4],
      ]),
    ).toEqual([0, 1]);
  });

  it("handles more rows than columns and the reverse", () => {
    expect(bestAssignment([[1], [5], [2]])).toEqual([-1, 0, -1]);
    expect(bestAssignment([[1, 5, 2]])).toEqual([1]);
    expect(bestAssignment([])).toEqual([]);
  });
});

describe("planNextAttacks", () => {
  it("mirrors an even war", () => {
    const plan = planNextAttacks({
      attackers: [attacker(1, 16), attacker(2, 15), attacker(3, 14)],
      bases: [base(1, 16), base(2, 15), base(3, 14)],
      attacksPerMember: 2,
    });
    expect(targets(plan)).toEqual({ 1: 1, 2: 2, 3: 3 });
    expect(plan.attacks[0]).toMatchObject({ expected: 2.4, gain: 2.4 });
    expect(plan.free).toEqual([]);
  });

  it("sends the strongest attacker to the strongest base", () => {
    // A Town Hall 17 on the 15 would leave the 15 against the 17: worse in total.
    const plan = planNextAttacks({
      attackers: [attacker(1, 15), attacker(2, 17)],
      bases: [base(1, 17), base(2, 15)],
      attacksPerMember: 1,
    });
    expect(targets(plan)).toEqual({ 1: 2, 2: 1 });
  });

  it("counts only stars beyond what the base has given up", () => {
    const plan = planNextAttacks({
      attackers: [attacker(1, 16)],
      bases: [base(1, 16, 3), base(2, 16, 2), base(3, 15, 1)],
      attacksPerMember: 2,
    });
    // Two new stars on the Town Hall 15 beat 0.4 on the two-starred 16.
    expect(targets(plan)).toEqual({ 1: 3 });
    expect(plan.attacks[0]?.gain).toBeCloseTo(1.9);
  });

  it("skips those out of attacks and bases they've hit", () => {
    const plan = planNextAttacks({
      attackers: [
        attacker(1, 16, [
          { defenderTag: "#B1", stars: 2 },
          { defenderTag: "#B2", stars: 3 },
        ]),
        attacker(2, 16, [{ defenderTag: "#B1", stars: 2 }]),
      ],
      bases: [base(1, 16, 2), base(2, 16, 3), base(3, 16, 0)],
      attacksPerMember: 2,
    });
    expect(targets(plan)).toEqual({ 2: 3 });
  });

  it("leaves an attacker free when nothing is left to gain", () => {
    const plan = planNextAttacks({
      attackers: [attacker(1, 16), attacker(2, 16)],
      bases: [base(1, 16, 3), base(2, 16)],
      attacksPerMember: 1,
    });
    // Base 2 goes to its mirror; base 1 has nothing left, so attacker 1 is free.
    expect(targets(plan)).toEqual({ 2: 2 });
    expect(plan.free.map((a) => a.mapPosition)).toEqual([1]);
  });
});
