import { describe, expect, it } from "vitest";
import { capitalsDestroyed, raidParticipation } from "../src/raid";

const raider = (tag: string, attacks: number, looted: number, bonus = 0) => ({
  tag,
  name: tag,
  attacks,
  attackLimit: 5,
  bonusAttackLimit: bonus,
  capitalResourcesLooted: looted,
});

describe("raidParticipation", () => {
  it("sorts raiders by loot and finds who hasn't raided or finished", () => {
    const roster = ["#A", "#B", "#C", "#D"].map((tag) => ({ tag, name: tag }));
    const result = raidParticipation(roster, [
      raider("#B", 5, 12_000),
      raider("#A", 6, 20_000, 1),
      raider("#X", 2, 4_000), // left the clan since
    ]);
    expect(result.raiders.map((r) => r.tag)).toEqual(["#A", "#B", "#X"]);
    expect(result.idle.map((m) => m.tag)).toEqual(["#C", "#D"]);
    expect(result.unfinished.map((r) => r.tag)).toEqual(["#X"]);
    expect(result.attacks).toBe(13);
    expect(result.looted).toBe(36_000);
  });
});

describe("capitalsDestroyed", () => {
  it("counts the raids that took every district", () => {
    const raid = (districtsDestroyed: number, districtCount: number) => ({
      districtsDestroyed,
      districtCount,
    });
    expect(capitalsDestroyed([raid(9, 9), raid(6, 9), raid(8, 8)])).toBe(2);
    expect(capitalsDestroyed([])).toBe(0);
  });
});
