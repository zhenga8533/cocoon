import type { GameArtManifest } from "@cocoon/assets";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { GameIcon } from "./GameIcon";

function renderIcon(art: GameArtManifest | null, artKey = "cannon") {
  const client = new QueryClient();
  client.setQueryData(["art"], art);
  return render(
    <QueryClientProvider client={client}>
      <GameIcon artKey={artKey} level={7} alt="Cannon" fallback={<span>placeholder</span>} />
    </QueryClientProvider>,
  );
}

const art: GameArtManifest = {
  version: 2,
  fingerprint: "475cb6a2d13043762034ddd6a198bad23e0782eb",
  icons: {
    cannon: { 1: "icons/cannon.000000000001.webp", 5: "icons/cannon.000000000005.webp" },
    // Not a real file: the server answers 404 for it, like an icon from an older build.
    mortar: { 1: "icons/mortar.0000000000ff.webp" },
  },
};

describe("GameIcon", () => {
  it("shows the placeholder when there's no art", async () => {
    const screen = await renderIcon(null);
    await expect.element(screen.getByText("placeholder")).toBeVisible();
  });

  it("shows the placeholder for items without art", async () => {
    const screen = await renderIcon(art, "bomb");
    await expect.element(screen.getByText("placeholder")).toBeVisible();
  });

  it("shows the icon of the closest level", async () => {
    const screen = await renderIcon(art);
    await expect
      .element(screen.getByRole("img", { name: "Cannon" }))
      .toHaveAttribute("src", "/game/icons/cannon.000000000005.webp");
  });

  it("falls back if the icon can't load", async () => {
    const screen = await renderIcon(art, "mortar");
    await expect.element(screen.getByText("placeholder")).toBeVisible();
    expect(screen.container.querySelector("img")).toBeNull();
  });
});
