import type { AssetManifest } from "@cocoon/assets";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { GameIcon } from "./GameIcon";

function renderIcon(manifest: AssetManifest | null, artKey = "cannon") {
  const client = new QueryClient();
  client.setQueryData(["art-manifest"], manifest);
  return render(
    <QueryClientProvider client={client}>
      <GameIcon artKey={artKey} level={7} alt="Cannon" fallback={<span>placeholder</span>} />
    </QueryClientProvider>,
  );
}

const manifest: AssetManifest = {
  baseUrl: "/art",
  icons: { cannon: { 1: "cannon-1.000000000001.webp", 5: "cannon-5.000000000005.webp" } },
};

describe("GameIcon", () => {
  it("shows the placeholder when there's no art", async () => {
    const screen = await renderIcon(null);
    await expect.element(screen.getByText("placeholder")).toBeVisible();
  });

  it("shows the placeholder for items without art", async () => {
    const screen = await renderIcon(manifest, "mortar");
    await expect.element(screen.getByText("placeholder")).toBeVisible();
  });

  it("uses the closest art, and falls back if the image can't load", async () => {
    const screen = await renderIcon(manifest);
    const img = screen.getByRole("img", { name: "Cannon" });
    await expect.element(img).toHaveAttribute("src", "/art/cannon-5.000000000005.webp");
    // The test server has no /art files, so the image fails and the placeholder returns.
    await expect.element(screen.getByText("placeholder")).toBeVisible();
    expect(screen.container.querySelector("img")).toBeNull();
  });
});
