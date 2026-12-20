import { describe, expect, it } from "vitest";
import { memberWarStats } from "../src/history";

const attack = (stars: number, destructionPercentage: number) => ({ stars, destructionPercentage });
const member = (tag: string, name: string, attacks: ReturnType<typeof attack>[]) => ({
  tag,
  name,
  mapPosition: 1,
  attacks,
});

describe("memberWarStats", () => {
  it("adds up attacks, stars and misses over finished wars", () => {
    const stats = memberWarStats([
      {
        state: "warEnded",
        attacksPerMember: 2,
        clan: {
          members: [
            member("#A", "Ann (new name)", [attack(3, 100), attack(2, 80)]),
            member("#B", "Ben", []),
          ],
        },
      },
      {
        state: "warEnded",
        attacksPerMember: 2,
        clan: {
          members: [member("#A", "Ann", [attack(1, 40)]), member("#B", "Ben", [attack(3, 100)])],
        },
      },
    ]);
    expect(stats).toEqual([
      {
        tag: "#A",
        name: "Ann (new name)",
        wars: 2,
        available: 4,
        attacks: 3,
        stars: 6,
        threeStars: 1,
        destruction: 220,
      },
      {
        tag: "#B",
        name: "Ben",
        wars: 2,
        available: 4,
        attacks: 1,
        stars: 3,
        threeStars: 1,
        destruction: 100,
      },
    ]);
  });

  it("leaves out wars still being fought and counts league wars at one attack", () => {
    const stats = memberWarStats([
      { state: "inWar", attacksPerMember: 2, clan: { members: [member("#A", "Ann", [])] } },
      { state: "warEnded", attacksPerMember: 1, clan: { members: [member("#A", "Ann", [])] } },
    ]);
    expect(stats[0]).toMatchObject({ wars: 1, available: 1, attacks: 0 });
  });
});
