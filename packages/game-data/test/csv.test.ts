import { describe, expect, it } from "vitest";
import { entryValue, parseCsvRecords, parseSupercellCsv } from "../pipeline/csv.ts";

describe("parseCsvRecords", () => {
  it("handles quotes, doubled quotes, commas and line endings", () => {
    const text = '\uFEFF"Name","Info"\r\n"Hog, Rider","He said ""hi"""\n"Multi\nline",x';
    expect(parseCsvRecords(text)).toEqual([
      ["Name", "Info"],
      ["Hog, Rider", 'He said "hi"'],
      ["Multi\nline", "x"],
    ]);
  });

  it("rejects an unterminated quote", () => {
    expect(() => parseCsvRecords('"open')).toThrow(SyntaxError);
  });
});

describe("parseSupercellCsv", () => {
  const table = parseSupercellCsv(
    [
      '"Name","TID","Level","Flying","Costs"',
      '"String","String","int","boolean","int"',
      '"Dragon","TID_DRAGON","1","TRUE","10;20"',
      '"","","2","",""',
      "",
      '"Balloon","TID_BALLOON","1","false",""',
    ].join("\n"),
  );

  it("groups level rows under their entry and numbers entries", () => {
    expect(table.entries.map((e) => [e.name, e.index, e.rows.length])).toEqual([
      ["Dragon", 0, 2],
      ["Balloon", 1, 1],
    ]);
  });

  it("converts cells by the type row and drops blanks", () => {
    const [dragon] = table.entries;
    expect(dragon?.rows[0]).toEqual({
      Name: "Dragon",
      TID: "TID_DRAGON",
      Level: 1,
      Flying: true,
      Costs: "10;20",
    });
    expect(dragon?.rows[1]).toEqual({ Level: 2 });
    expect(entryValue(table.entries[1] as never, "Flying")).toBe(false);
  });

  it("rejects bad booleans and level rows without an entry", () => {
    expect(() => parseSupercellCsv("A,B\nString,boolean\nx,maybe")).toThrow(/boolean/);
    expect(() => parseSupercellCsv("A,B\nString,int\n,1")).toThrow(/before the first entry/);
  });
});
