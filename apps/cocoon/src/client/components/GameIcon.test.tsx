import { type Art, type ArtMap, FANKIT_CDN } from "@cocoon/assets";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { GameIcon } from "./GameIcon";

function renderIcon(art: Art | null, artKey = "cannon") {
  const client = new QueryClient();
  client.setQueryData(["art"], art);
  return render(
    <QueryClientProvider client={client}>
      <GameIcon
        artKey={artKey}
        level={7}
        px={28}
        alt="Cannon"
        fallback={<span>placeholder</span>}
      />
    </QueryClientProvider>,
  );
}

// Not real Fan Kit files: the CDN answers 404 for them, like a removed image.
const fankit: ArtMap = {
  version: 1,
  icons: { cannon: { 1: "nope000001.png", 5: "nope000005.png" } },
};
const art: Art = { game: null, fankit };

describe("GameIcon", () => {
  it("shows the placeholder when there's no art", async () => {
    const screen = await renderIcon(null);
    await expect.element(screen.getByText("placeholder")).toBeVisible();
  });

  it("shows the placeholder for items without art", async () => {
    const screen = await renderIcon(art, "mortar");
    await expect.element(screen.getByText("placeholder")).toBeVisible();
  });

  it("prefers the icon drawn from the game files", async () => {
    const game = {
      version: 2 as const,
      fingerprint: "475cb6a2d13043762034ddd6a198bad23e0782eb",
      icons: { cannon: { 1: "icons/cannon.0123456789ab.webp" } },
    };
    const screen = await renderIcon({ game, fankit });
    await expect
      .element(screen.getByRole("img", { name: "Cannon" }))
      .toHaveAttribute("src", "/game/icons/cannon.0123456789ab.webp");
  });

  it("links the closest art at a sharp size, and falls back if it can't load", async () => {
    const screen = await renderIcon(art);
    const img = screen.getByRole("img", { name: "Cannon" });
    await expect
      .element(img)
      .toHaveAttribute("src", `${FANKIT_CDN}nope000005.png?width=64&format=webp`);
    await expect.element(img).toHaveAttribute("referrerpolicy", "no-referrer");
    await expect.element(screen.getByText("placeholder")).toBeVisible();
    expect(screen.container.querySelector("img")).toBeNull();
  });
});
