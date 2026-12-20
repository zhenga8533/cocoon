import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { createAppRouter } from "../router";
import { useVillages } from "../villages";

async function renderTools(path: string) {
  const router = createAppRouter({ initialPath: path });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const screen = await render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { screen, router };
}

beforeEach(() => {
  localStorage.clear();
  useVillages.setState({ villages: {}, removed: {}, currentId: null, history: {} });
});

describe("the army builder", () => {
  it("reads an army from the URL and counts it against the Town Hall's room", async () => {
    const { screen } = await renderTools("/tools?th=16&army=u10x0-5x1-2x68s2x0");
    await expect.element(screen.getByRole("heading", { name: "Your army" })).toBeVisible();
    await expect
      .element(screen.getByRole("meter", { name: "Troops" }))
      .toHaveAttribute("aria-valuetext", "15 of 320");
    await expect
      .element(screen.getByRole("meter", { name: "Spells" }))
      .toHaveAttribute("aria-valuetext", "2 of 11");
    await expect
      .element(screen.getByRole("meter", { name: "Siege machines" }))
      .toHaveAttribute("aria-valuetext", "2 of 3");
    await expect
      .element(screen.getByRole("link", { name: "Open army in game" }))
      .toHaveAttribute(
        "href",
        "https://link.clashofclans.com/en?action=CopyArmy&army=u10x0-5x1-2x68s2x0",
      );
  });

  it("adds a unit with a tap and keeps it in the URL", async () => {
    const { screen, router } = await renderTools("/tools?th=16");
    await screen.getByRole("button", { name: "Add Giant" }).click();
    await screen.getByRole("button", { name: "Add Giant" }).click();
    await expect.element(screen.getByRole("textbox", { name: "Giant count" })).toHaveValue("2");
    expect(router.state.location.search).toMatchObject({ army: "u2x2" });
  });

  it("fills the Clan Castle separately", async () => {
    const { screen, router } = await renderTools("/tools?th=16");
    await screen.getByRole("tab", { name: "Clan Castle" }).click();
    await screen.getByRole("button", { name: "Add Hog Rider" }).click();
    await expect
      .element(screen.getByRole("meter", { name: "Troops" }))
      .toHaveAttribute("aria-valuetext", "5 of 50");
    expect(router.state.location.search).toMatchObject({ cc: "u1x24" });
    expect(router.state.location.search).not.toHaveProperty("army");
  });

  it("won't add what doesn't fit", async () => {
    // Town Hall 1 has one camp of 20, already full of Barbarians.
    const { screen } = await renderTools("/tools?th=1&army=u20x0");
    await expect.element(screen.getByRole("button", { name: "Add Barbarian" })).toBeDisabled();
  });

  it("adds super troops, two kinds at most", async () => {
    const { screen, router } = await renderTools("/tools?th=16");
    await screen.getByRole("button", { name: "Add Super Barbarian" }).click();
    await screen.getByRole("button", { name: "Add Sneaky Goblin" }).click();
    await expect
      .element(screen.getByRole("meter", { name: "Troops" }))
      .toHaveAttribute("aria-valuetext", "8 of 320");
    expect(router.state.location.search).toMatchObject({ army: "u1x44-1x47" });
    await expect.element(screen.getByRole("button", { name: "Add Super Giant" })).toBeDisabled();
    // More of a boosted one is fine.
    await expect.element(screen.getByRole("button", { name: "Add Super Barbarian" })).toBeEnabled();
    await expect.element(screen.getByText("Boost up to 2 at once (2 of 2)")).toBeVisible();
  });

  it("lets the Clan Castle hold any super troops", async () => {
    const { screen } = await renderTools("/tools?th=16&army=u1x44-1x47");
    await screen.getByRole("tab", { name: "Clan Castle" }).click();
    await expect.element(screen.getByRole("button", { name: "Add Super Giant" })).toBeEnabled();
  });

  it("flags an army link with too many super troops", async () => {
    const { screen } = await renderTools("/tools?th=16&army=u1x44-1x45-1x46");
    await expect
      .element(screen.getByText("3 super troops: only 2 can be boosted at once."))
      .toBeVisible();
  });

  it("has no super troops below the Town Hall that can boost them", async () => {
    const { screen } = await renderTools("/tools?th=9");
    await expect.element(screen.getByRole("button", { name: "Add Barbarian" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Super troops" }).elements()).toHaveLength(0);
  });

  it("ignores an army link it can't read", async () => {
    const { screen } = await renderTools("/tools?army=u1x0--x");
    await expect.element(screen.getByText("Nothing added yet.")).toBeVisible();
  });
});

describe("the wall calculator", () => {
  it("adds up the cost of raising walls to a level", async () => {
    const { screen } = await renderTools("/tools?view=walls&th=16");
    await expect.element(screen.getByRole("heading", { name: "Cost to level 17" })).toBeVisible();
    const field = screen.getByRole("textbox", { name: "Walls at level 15" });
    await field.fill("10");
    await screen.getByRole("heading", { name: "Your walls" }).click();
    // Level 16 then 17: 4,000,000 + 5,000,000 a wall, in gold or elixir.
    await expect.element(screen.getByText("90,000,000")).toBeVisible();
    await expect.element(screen.getByText("10 of 325 walls placed")).toBeVisible();
  });
});

describe("the spell calculator", () => {
  it("lists the Lightning and Earthquake mixes that destroy a building", async () => {
    const { screen } = await renderTools("/tools?view=spells&th=17");
    await expect.element(screen.getByRole("heading", { name: /^Air Defense \d+$/ })).toBeVisible();
    const rows = screen.getByRole("row");
    // A header, then at least the all-Lightning row.
    await expect.poll(() => rows.elements().length).toBeGreaterThan(1);
    expect(rows.elements()[1]?.textContent).toMatch(/^0\d+\d+$/);
  });

  it("takes hero equipment strikes off the target first", async () => {
    const { screen } = await renderTools("/tools?view=spells&th=17");
    // Lightning spells in the all-Lightning row.
    const zaps = () =>
      Number(screen.getByRole("row").elements()[1]?.querySelectorAll("td")[1]?.textContent);
    await expect.poll(zaps).toBeGreaterThan(0);
    const before = zaps();
    await screen.getByRole("combobox", { name: "Fireball" }).click();
    await screen.getByRole("option", { name: "Level 1 · 1,500" }).click();
    await expect.element(screen.getByText("Fireball takes 1,500 off first.")).toBeVisible();
    await expect.poll(zaps).toBeLessThan(before);
  });

  it("says when hero equipment destroys the target alone", async () => {
    const { screen } = await renderTools("/tools?view=spells&th=17");
    await screen.getByRole("combobox", { name: "Target", exact: true }).click();
    await screen.getByRole("option", { name: "Cannon", exact: true }).click();
    await screen.getByRole("combobox", { name: "Target level" }).click();
    await screen.getByRole("option", { name: "Level 1", exact: true }).click();
    await screen.getByRole("combobox", { name: "Fireball" }).click();
    await screen.getByRole("option", { name: "Level 1 · 1,500" }).click();
    await expect.element(screen.getByText("Fireball destroys it without spells.")).toBeVisible();
  });

  it("says when Lightning isn't unlocked yet", async () => {
    const { screen } = await renderTools("/tools?view=spells&th=3");
    await expect.element(screen.getByText("Lightning unlocks at Town Hall 5.")).toBeVisible();
  });
});

describe("the loot calculator", () => {
  it("caps what an attack takes from full storages", async () => {
    const { screen } = await renderTools("/tools?view=loot&th=17");
    await expect.element(screen.getByRole("heading", { name: "Loot at risk" })).toBeVisible();
    // Town Hall 17's storages give up at most 1,680,000 gold and elixir each.
    await expect.poll(() => screen.getByText("1,680,000").elements().length).toBe(2);
    expect(document.querySelector("tr[aria-current]")?.textContent).toMatch(/^TH 17 100%/);
  });

  it("takes a share of collectors on top", async () => {
    const { screen } = await renderTools("/tools?view=loot&th=17");
    const field = screen.getByRole("textbox", { name: "Gold in mines, collectors and drills" });
    await field.fill("100000");
    await screen.getByRole("heading", { name: "Loot at risk" }).click();
    await expect.element(screen.getByText("1,730,000")).toBeVisible();
  });
});
