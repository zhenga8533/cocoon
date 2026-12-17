import { describe, expect, it } from "vitest";
import { encodeTag, isValidTag, normalizeTag } from "../src/tag";

describe("normalizeTag", () => {
  it("adds the hash and uppercases", () => {
    expect(normalizeTag("2pp")).toBe("#2PP");
    expect(normalizeTag("  #2pp  ")).toBe("#2PP");
  });

  it("maps the letter O to zero", () => {
    expect(normalizeTag("#Y9O8")).toBe("#Y908");
  });

  it("rejects characters outside the tag alphabet", () => {
    expect(normalizeTag("#ABC")).toBeNull();
    expect(normalizeTag("#2P")).toBeNull();
    expect(normalizeTag("")).toBeNull();
    expect(isValidTag("#2PP")).toBe(true);
  });
});

describe("encodeTag", () => {
  it("escapes the hash for URL paths", () => {
    expect(encodeTag("#2PP")).toBe("%232PP");
  });
});
