import { describe, expect, it } from "vitest";
import { capitalsDestroyed, nextRaidWeekend, raidParticipation } from "../src/raid";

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

describe("nextRaidWeekend", () => {
  it("finds the next Friday at 07:00 UTC", () => {
    // Sunday 20 December 2026.
    expect(nextRaidWeekend(Date.UTC(2026, 11, 20, 12))).toEqual({
      start: Date.UTC(2026, 11, 25, 7),
      end: Date.UTC(2026, 11, 28, 7),
    });
    // Friday before 07:00, then after.
    expect(nextRaidWeekend(Date.UTC(2026, 11, 25, 6)).start).toBe(Date.UTC(2026, 11, 25, 7));
    expect(nextRaidWeekend(Date.UTC(2026, 11, 25, 8)).start).toBe(Date.UTC(2027, 0, 1, 7));
  });
});
