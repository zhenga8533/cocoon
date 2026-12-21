import { describe, expect, it } from "vitest";
import { readGameLayoutLink } from "../src/index";

describe("readGameLayoutLink", () => {
  it("reads a home village layout link and tidies it", () => {
    expect(
      readGameLayoutLink(
        "  https://link.clashofclans.com/de?action=OpenLayout&id=TH16%3AHV%3AAAAAOQAAAAIs&utm=x ",
      ),
    ).toEqual({
      url: "https://link.clashofclans.com/en?action=OpenLayout&id=TH16%3AHV%3AAAAAOQAAAAIs",
      village: "home",
      hallLevel: 16,
    });
  });

  it("knows a Builder Base layout", () => {
    const link = readGameLayoutLink(
      "https://link.clashofclans.com/en?action=OpenLayout&id=BH10%3ABB%3AAAAAAQAAAAI",
    );
    expect(link?.village).toBe("builderBase");
    expect(link?.hallLevel).toBe(10);
  });

  it("refuses links that aren't the game's layout links", () => {
    for (const text of [
      "not a link",
      "https://example.com/en?action=OpenLayout&id=TH16%3AHV%3AAAAA",
      "https://link.clashofclans.com.evil.test/en?action=OpenLayout&id=TH16",
      "https://link.clashofclans.com/en?action=CopyArmy&army=u10x0",
      "https://link.clashofclans.com/en?action=OpenLayout",
      "https://link.clashofclans.com/en?action=OpenLayout&id=%3Cscript%3E",
      "javascript:alert(1)",
    ]) {
      expect(readGameLayoutLink(text)).toBeNull();
    }
  });
});
