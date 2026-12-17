import { describe, expect, it } from "vitest";
import { parseVillageExport, summarizeVillageExport } from "../src/villageExport";

// Synthetic fixture in the export's shape. Replace with anonymised real exports once collected.
const fixture = {
  tag: "#2PP",
  timestamp: 1_765_000_000,
  buildings: [
    { data: 1_000_001, lvl: 16, cnt: 1 },
    { data: 1_000_010, lvl: 14, cnt: 250 },
    { data: 1_000_008, lvl: 20, cnt: 1, timer: 86_400 },
  ],
  traps: [{ data: 12_000_000, lvl: 9, cnt: 4 }],
  heroes: [{ data: 28_000_000, lvl: 95, timer: 3_600 }],
  someFutureField: { kept: true },
};

describe("parseVillageExport", () => {
  it("parses an export and keeps unknown fields", () => {
    const result = parseVillageExport(JSON.stringify(fixture));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.units).toEqual([]);
    expect(result.value.someFutureField).toEqual({ kept: true });
  });

  it("explains invalid JSON and unexpected shapes", () => {
    expect(parseVillageExport("{not json")).toMatchObject({ ok: false });
    expect(parseVillageExport(JSON.stringify({ buildings: [{ lvl: 3 }] }))).toMatchObject({
      ok: false,
    });
  });
});

describe("summarizeVillageExport", () => {
  it("counts items and upgrades in progress", () => {
    const result = parseVillageExport(JSON.stringify(fixture));
    if (!result.ok) throw new Error(result.error);
    expect(summarizeVillageExport(result.value)).toEqual({
      tag: "#2PP",
      buildings: 252,
      traps: 4,
      upgradesInProgress: 2,
    });
  });
});
