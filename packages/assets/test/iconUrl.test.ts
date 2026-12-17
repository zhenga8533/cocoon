import { describe, expect, it } from "vitest";
import { type AssetManifest, iconUrl } from "../src/index";

const manifest: AssetManifest = {
  baseUrl: "https://assets.example/",
  icons: { cannon: { 1: "cannon-1.a1.webp", 5: "cannon-5.b2.webp", 9: "cannon-9.c3.webp" } },
};

describe("iconUrl", () => {
  it("uses the closest lower level with its own art", () => {
    expect(iconUrl(manifest, "cannon", 1)).toBe("https://assets.example/cannon-1.a1.webp");
    expect(iconUrl(manifest, "cannon", 7)).toBe("https://assets.example/cannon-5.b2.webp");
    expect(iconUrl(manifest, "cannon", 21)).toBe("https://assets.example/cannon-9.c3.webp");
  });

  it("returns null for unknown items and levels below the first art", () => {
    expect(iconUrl(manifest, "mortar")).toBeNull();
    expect(iconUrl(manifest, "cannon", 0)).toBeNull();
  });
});
