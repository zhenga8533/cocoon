import { encodeLayout, VillageExport } from "@cocoon/core";
import type { GameDataBundle } from "@cocoon/game-data";
import bundleJson from "@cocoon/game-data/data/game-data.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { NO_VILLAGE, useEquipmentPlans } from "../equipmentPlan";
import { useLayouts } from "../layouts";
import { createAppRouter } from "../router";
import { useVillageNames } from "../villageNames";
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

describe("the village picker", () => {
  const bundle = bundleJson as GameDataBundle;
  const id = (key: string) =>
    bundle.items.find((i) => i.key === key && i.village === "home")?.id ?? 0;
  const save = (tag: string, townHall: number, vial: number, lightning: number, walls: number) =>
    useVillages.getState().save(
      VillageExport.parse({
        tag,
        buildings: [
          { data: id("town-hall"), lvl: townHall },
          { data: id("wall"), lvl: 5, cnt: walls },
        ],
        spells: [{ data: id("lightning-spell"), lvl: lightning }],
        equipment: [{ data: id("rage-vial"), lvl: vial }],
      }),
    );
  beforeEach(() => {
    useEquipmentPlans.setState({ plans: {} });
    useVillageNames.setState({ names: { "#AAA": "Main", "#BBB": "Mini" } });
    save("#BBB", 11, 2, 3, 20);
    save("#AAA", 13, 9, 6, 75);
  });
  const pick = async (screen: Awaited<ReturnType<typeof renderTools>>["screen"], name: string) => {
    await screen.getByRole("combobox", { name: "Fill in from" }).click();
    await screen.getByRole("option", { name }).click();
    await expect.element(screen.getByRole("listbox")).not.toBeInTheDocument();
  };

  it("fills in from the picked village by name, its Town Hall included", async () => {
    const { screen, router } = await renderTools("/tools?view=walls&th=9");
    await expect
      .element(screen.getByRole("combobox", { name: "Fill in from" }))
      .toHaveTextContent("Main · TH 13");
    await expect.element(screen.getByText(/^75 of /)).toBeVisible();
    await pick(screen, "Mini · TH 11");
    await expect.element(screen.getByText(/^20 of /)).toBeVisible();
    await expect
      .element(screen.getByRole("combobox", { name: "Town Hall" }))
      .toHaveTextContent("Town Hall 11");
    expect(router.state.location.search).not.toHaveProperty("th");
    await pick(screen, "No village");
    await expect.element(screen.getByText(/^0 of /)).toBeVisible();
  });

  it("undoes typed walls back to the village's", async () => {
    const { screen } = await renderTools("/tools?view=walls");
    await screen.getByRole("textbox", { name: "Walls at level 4" }).fill("10");
    await userEvent.keyboard("{Tab}");
    await expect.element(screen.getByText(/^85 of /)).toBeVisible();
    await screen.getByRole("button", { name: "Back to your village's" }).click();
    await expect.element(screen.getByText(/^75 of /)).toBeVisible();
  });

  it("keeps an ore plan for each village", async () => {
    const { screen } = await renderTools("/tools?view=equipment");
    const plans = () => useEquipmentPlans.getState().plans;
    await screen.getByRole("button", { name: "Max what you have" }).click();
    await expect.poll(() => plans()["#AAA"]?.pieces["rage-vial"]?.target).toBeGreaterThan(9);
    await pick(screen, "Mini · TH 11");
    await expect
      .element(screen.getByRole("combobox", { name: "Rage Vial goal" }))
      .toHaveTextContent("Level 2");
    expect(plans()["#BBB"]?.pieces["rage-vial"]).toEqual({ current: 2, target: 2 });
    // A newer export moves the level on and keeps the goal.
    const goal = plans()["#AAA"]?.pieces["rage-vial"]?.target;
    await new Promise((resolve) => setTimeout(resolve, 5));
    save("#AAA", 13, 10, 6, 75);
    await expect
      .poll(() => plans()["#AAA"]?.pieces["rage-vial"])
      .toEqual({ current: 10, target: goal });
    // Removing a village removes its plan.
    useVillages.getState().remove("#BBB");
    expect(plans()).not.toHaveProperty("#BBB");
  });

  it("starts spells at the village's levels", async () => {
    const { screen } = await renderTools("/tools?view=spells");
    await expect
      .element(screen.getByRole("combobox", { name: "Lightning Spell" }))
      .toHaveTextContent("Level 6");
    await pick(screen, "Mini · TH 11");
    await expect
      .element(screen.getByRole("combobox", { name: "Lightning Spell" }))
      .toHaveTextContent("Level 3");
  });

  it("gives the old single ore plan to the village opened last", async () => {
    localStorage.setItem(
      "cocoon:equipment",
      JSON.stringify({
        version: 1,
        state: {
          pieces: { "rage-vial": { current: 1, target: 12 } },
          warsPerWeek: 3,
          warResult: "draw",
          other: { shinyOre: 5, glowyOre: 0, starryOre: 0 },
        },
      }),
    );
    await useEquipmentPlans.persist.rehydrate();
    expect(useEquipmentPlans.getState().plans).toMatchObject({
      "#AAA": { warsPerWeek: 3, pieces: { "rage-vial": { target: 12 } } },
    });
  });
});

describe("the army builder", () => {
  it("reads an army from the URL and counts it against the Town Hall's room", async () => {
    const { screen } = await renderTools("/tools?th=16&army=u10x0-5x1-2x51s2x0");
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
        "https://link.clashofclans.com/en?action=CopyArmy&army=u10x0-5x1-2x51s2x0",
      );
  });

  it("adds a unit with a tap and keeps it in the URL", async () => {
    const { screen, router } = await renderTools("/tools?th=16");
    await screen.getByRole("button", { name: "Add Giant" }).click();
    await screen.getByRole("button", { name: "Add Giant" }).click();
    await expect.element(screen.getByRole("textbox", { name: "Giant count" })).toHaveValue("2");
    expect(router.state.location.search).toMatchObject({ army: "u2x3" });
  });

  it("keeps seasonal troops and spells in a fold of their own", async () => {
    const { screen, router } = await renderTools("/tools?th=16");
    const fold = screen.getByRole("button", { name: /^Seasonal \(\d+\)/ });
    await expect.element(fold).toHaveAttribute("aria-expanded", "false");
    await fold.click();
    await screen.getByRole("button", { name: "Add Ice Wizard" }).click();
    await expect
      .element(screen.getByRole("meter", { name: "Troops" }))
      .toHaveAttribute("aria-valuetext", "4 of 320");
    expect(router.state.location.search).toMatchObject({ army: expect.stringMatching(/^u1x\d+$/) });
  });

  it("opens the seasonal fold for a shared army that has one", async () => {
    const { screen } = await renderTools("/tools?th=16&army=s1x6");
    await expect
      .element(screen.getByRole("button", { name: /^Seasonal/ }))
      .toHaveAttribute("aria-expanded", "true");
    // Santa's Surprise takes two spell slots.
    await expect
      .element(screen.getByRole("meter", { name: "Spells" }))
      .toHaveAttribute("aria-valuetext", "2 of 11");
  });

  it("fills the Clan Castle separately", async () => {
    const { screen, router } = await renderTools("/tools?th=16");
    await screen.getByRole("tab", { name: "Clan Castle" }).click();
    await screen.getByRole("button", { name: "Add Hog Rider" }).click();
    await expect
      .element(screen.getByRole("meter", { name: "Troops" }))
      .toHaveAttribute("aria-valuetext", "5 of 50");
    expect(router.state.location.search).toMatchObject({ cc: "u1x11" });
    expect(router.state.location.search).not.toHaveProperty("army");
  });

  it("adds squads to the army but not the Clan Castle", async () => {
    // Even from a link: a Clan Castle can't hold a squad (row 195).
    const { screen, router } = await renderTools("/tools?th=19&cc=u1x11-1x195");
    const squads = screen.getByRole("region", { name: "Squads" });
    await squads.getByRole("button", { name: "Add P.E.K.K.A Titan Squad" }).click();
    // 44 at Town Hall 19, where it reaches level 3.
    await expect.element(screen.getByText("44 housing")).toBeVisible();
    expect(router.state.location.search).toMatchObject({ army: "u1x204" });
    await screen.getByRole("tab", { name: "Clan Castle" }).click();
    await expect.element(screen.getByText("5 housing")).toBeVisible();
    await expect.element(squads).not.toBeInTheDocument();
    await expect.element(screen.getByText("Barch Squad")).not.toBeInTheDocument();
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
    expect(router.state.location.search).toMatchObject({ army: "u1x26-1x55" });
    await expect.element(screen.getByRole("button", { name: "Add Super Giant" })).toBeDisabled();
    // More of a boosted one is fine.
    await expect.element(screen.getByRole("button", { name: "Add Super Barbarian" })).toBeEnabled();
    await expect.element(screen.getByText("Boost up to 2 at once (2 of 2)")).toBeVisible();
  });

  it("lets the Clan Castle hold any super troops", async () => {
    const { screen } = await renderTools("/tools?th=16&army=u1x26-1x55");
    await screen.getByRole("tab", { name: "Clan Castle" }).click();
    await expect.element(screen.getByRole("button", { name: "Add Super Giant" })).toBeEnabled();
  });

  it("flags an army link with too many super troops", async () => {
    const { screen } = await renderTools("/tools?th=16&army=u1x26-1x27-1x29");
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

  it("does the Builder Base's walls, which take elixir too from level 7", async () => {
    const { screen } = await renderTools("/tools?view=walls&th=16");
    await screen.getByRole("combobox", { name: "Village" }).click();
    await screen.getByRole("option", { name: "Builder Base" }).click();
    await expect.element(screen.getByRole("combobox", { name: "Builder Hall" })).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "Cost to level 10" })).toBeVisible();
    await screen.getByRole("textbox", { name: "Walls at level 6" }).fill("10");
    await screen.getByRole("heading", { name: "Your walls" }).click();
    // Levels 7 to 10: 400,000 + 600,000 + 800,000 + 1,000,000 a wall.
    await expect.element(screen.getByText("28,000,000")).toBeVisible();
    await expect.element(screen.getByText("Builder gold or builder elixir")).toBeVisible();
    await expect.element(screen.getByText("10 of 180 walls placed")).toBeVisible();
    // Wall Rings pay for Builder Base walls too.
    await expect.element(screen.getByText(/Wall Ring/)).toBeVisible();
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
  it("shows what a war base pays, from the link's Town Hall", async () => {
    const { screen, router } = await renderTools("/tools?view=loot&war=16");
    const card = screen.getByRole("region", { name: "War loot" });
    await expect.element(card.getByText(/Attacking a Town Hall 16 base/)).toBeVisible();
    await expect.element(card.getByText("160,000").first()).toBeVisible();

    await card.getByRole("combobox", { name: "Enemy Town Hall" }).click();
    await screen.getByRole("option", { name: "Enemy Town Hall 14" }).click();
    await expect.element(card.getByText("140,000").first()).toBeVisible();
    expect(router.state.location.search).toMatchObject({ war: 14 });

    await screen.getByRole("tab", { name: "Attacks on you" }).click();
    await expect.element(screen.getByRole("region", { name: "Loot at risk" })).toBeVisible();
    expect(router.state.location.search).not.toHaveProperty("war");
  });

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

describe("the gem calculator", () => {
  it("prices finishing early in each village, and resources", async () => {
    const { screen } = await renderTools("/tools?view=gems");
    await expect.element(screen.getByRole("heading", { name: "Finish early" })).toBeVisible();
    const finish = screen.getByRole("region", { name: "Finish early" });
    await screen.getByRole("textbox", { name: "Days left" }).fill("1");
    await finish.getByRole("heading").click();
    // A day is a price the game states.
    await expect.element(finish.getByText("≈ 260")).toBeVisible();
    await finish.getByRole("radio", { name: "Builder Base" }).click();
    await expect.element(finish.getByText("≈ 260")).toBeVisible();

    const buy = screen.getByRole("region", { name: "Buy resources" });
    await screen.getByRole("textbox", { name: "Gold to buy" }).fill("1000000");
    await screen.getByRole("textbox", { name: "Dark elixir to buy" }).fill("10000");
    await buy.getByRole("heading").click();
    // 250 gems each, from the game's own price points.
    await expect.element(buy.getByText("≈ 500")).toBeVisible();
  });
});

describe("the layout editor", () => {
  beforeEach(() => {
    useLayouts.setState({ layouts: {} });
  });

  it("starts a layout with the Town Hall in the middle and places a piece", async () => {
    const { screen, router } = await renderTools("/tools?view=layouts&th=10");
    await expect.element(screen.getByText("None yet.")).toBeVisible();
    await screen.getByRole("button", { name: "Start a layout" }).click();
    await expect.element(screen.getByRole("application", { name: "Village map" })).toBeVisible();
    expect(router.state.location.search).toHaveProperty("layout");
    await expect.element(screen.getByText(/^1 of \d+ placed$/)).toBeVisible();

    await screen.getByRole("button", { name: /^Place Cannon, 0 of/ }).click();
    await expect.element(screen.getByRole("button", { name: "Done" })).toBeVisible();
    const map = screen.getByRole("application", { name: "Village map" });
    const box = map.element().getBoundingClientRect();
    // A tile near the top-left corner, well clear of the Town Hall.
    await map.click({ position: { x: box.width * 0.1, y: box.height * 0.1 } });
    await expect.element(screen.getByText(/^2 of \d+ placed$/)).toBeVisible();
    await expect.element(screen.getByRole("button", { name: /^Place Cannon, 1 of/ })).toBeVisible();
    // Saved in the store.
    const [saved] = Object.values(useLayouts.getState().layouts);
    expect(saved?.placements).toHaveLength(2);
  });

  it("opens a shared layout and saves a copy", async () => {
    const bundle = (await import("@cocoon/game-data/data/game-data.json"))
      .default as GameDataBundle;
    const [hall, cannon] = ["town-hall", "cannon"].map(
      (key) => bundle.items.find((i) => i.key === key && i.village === "home")?.id ?? 0,
    );
    const code = encodeLayout({
      townHall: 12,
      placements: [
        { id: hall ?? 0, x: 20, y: 20 },
        { id: cannon ?? 0, x: 2, y: 2 },
      ],
    });
    const { screen, router } = await renderTools(`/tools?view=layouts&share=${code}`);
    await expect.element(screen.getByText(/^2 of \d+ placed$/)).toBeVisible();
    await screen.getByRole("button", { name: "Save a copy" }).click();
    await expect.poll(() => Object.keys(useLayouts.getState().layouts)).toHaveLength(1);
    expect(router.state.location.search).not.toHaveProperty("share");
    expect(Object.values(useLayouts.getState().layouts)[0]).toMatchObject({
      name: "Shared layout",
      townHall: 12,
    });
  });

  it("shows what the defenses cover and switches a defense's mode", async () => {
    const bundle = (await import("@cocoon/game-data/data/game-data.json"))
      .default as GameDataBundle;
    const id = (key: string) =>
      bundle.items.find((i) => i.key === key && i.village === "home")?.id ?? 0;
    const code = encodeLayout({
      townHall: 13,
      placements: [
        { id: id("town-hall"), x: 20, y: 20 },
        { id: id("x-bow"), x: 15, y: 20 },
        { id: id("gold-storage"), x: 40, y: 40 },
      ],
    });
    const { screen } = await renderTools(`/tools?view=layouts&share=${code}`);
    // The Town Hall 13 weapon reaches the Town Hall; nothing reaches the far storage.
    await expect
      .element(screen.getByText("1 building is out of reach of every ground defense."))
      .toBeVisible();
    await expect
      .element(screen.getByText("1 building is out of reach of every air defense."))
      .toBeVisible();
    await expect.element(screen.getByText("Least covered, by ground defenses")).toBeVisible();

    await screen.getByRole("button", { name: "Ground cover" }).click();
    await expect.element(screen.getByTestId("heat-map")).toBeInTheDocument();
    await expect.element(screen.getByText("Ground defenses in range:")).toBeVisible();

    // Select the X-Bow from the map and switch it to ground and air.
    const map = screen.getByRole("application", { name: "Village map" });
    const box = map.element().getBoundingClientRect();
    await map.click({ position: { x: (box.width * 16.5) / 44, y: (box.height * 21.5) / 44 } });
    await expect.element(screen.getByTestId("range-ring")).toBeInTheDocument();
    await screen.getByRole("combobox", { name: "Mode" }).click();
    await screen.getByRole("option", { name: "Ground & Air Targeting X-Bow" }).click();
    await expect
      .poll(() => screen.getByRole("combobox", { name: "Mode" }).element().textContent)
      .toBe("Ground & Air Targeting X-Bow");
    await screen.getByRole("button", { name: "Air cover" }).click();
    await expect.element(screen.getByText("Least covered, by air defenses")).toBeVisible();
  });

  it("turns a one-way defense and saves where it points", async () => {
    const bundle = (await import("@cocoon/game-data/data/game-data.json"))
      .default as GameDataBundle;
    const id = (key: string) =>
      bundle.items.find((i) => i.key === key && i.village === "home")?.id ?? 0;
    const code = encodeLayout({
      townHall: 12,
      placements: [
        { id: id("town-hall"), x: 20, y: 20 },
        { id: id("air-sweeper"), x: 10, y: 10 },
      ],
    });
    const { screen } = await renderTools(`/tools?view=layouts&share=${code}`);
    const facing = () => screen.getByTestId("facing").element().getAttribute("transform") ?? "";
    await expect.poll(facing).toMatch(/^rotate\(0 /);

    const map = screen.getByRole("application", { name: "Village map" });
    const box = map.element().getBoundingClientRect();
    await map.click({ position: { x: (box.width * 11) / 44, y: (box.height * 11) / 44 } });
    await screen.getByRole("button", { name: "Turn right (R)" }).click();
    await expect.poll(facing).toMatch(/^rotate\(45 /);
    // The range shows as an arc, not a circle.
    await expect.element(screen.getByTestId("range-ring")).toBeInTheDocument();
    expect(screen.getByTestId("range-ring").element().querySelector("path")).not.toBeNull();

    // R on the map turns it too; Shift+R turns it back.
    (map.element() as SVGSVGElement).focus();
    await userEvent.keyboard("r");
    await expect.poll(facing).toMatch(/^rotate\(90 /);
    await userEvent.keyboard("{Shift>}R{/Shift}");
    await expect.poll(facing).toMatch(/^rotate\(45 /);

    await screen.getByRole("button", { name: "Save a copy" }).click();
    await expect.poll(() => Object.keys(useLayouts.getState().layouts)).toHaveLength(1);
    expect(Object.values(useLayouts.getState().layouts)[0]?.placements[1]).toMatchObject({
      facing: 45,
    });
  });

  it("removes pieces with a right-click, and undoes and redoes", async () => {
    const bundle = (await import("@cocoon/game-data/data/game-data.json"))
      .default as GameDataBundle;
    const id = (key: string) =>
      bundle.items.find((i) => i.key === key && i.village === "home")?.id ?? 0;
    const code = encodeLayout({
      townHall: 12,
      placements: [
        { id: id("town-hall"), x: 20, y: 20 },
        { id: id("cannon"), x: 2, y: 2 },
      ],
    });
    const { screen } = await renderTools(`/tools?view=layouts&share=${code}`);
    await expect.element(screen.getByText(/^2 of \d+ placed$/)).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Undo" })).toBeDisabled();

    const map = screen.getByRole("application", { name: "Village map" });
    const box = map.element().getBoundingClientRect();
    const cannon = { x: (box.width * 3) / 44, y: (box.height * 3) / 44 };
    await map.click({ button: "right", position: cannon });
    await expect.element(screen.getByText(/^1 of \d+ placed$/)).toBeVisible();

    await screen.getByRole("button", { name: "Undo" }).click();
    await expect.element(screen.getByText(/^2 of \d+ placed$/)).toBeVisible();
    await screen.getByRole("button", { name: "Redo" }).click();
    await expect.element(screen.getByText(/^1 of \d+ placed$/)).toBeVisible();
    // Ctrl+Z from the map undoes too.
    (map.element() as SVGSVGElement).focus();
    await userEvent.keyboard("{Control>}z{/Control}");
    await expect.element(screen.getByText(/^2 of \d+ placed$/)).toBeVisible();

    // Alt-click picks up the Cannon's kind to place more.
    await map.click({ modifiers: ["Alt"], position: cannon });
    await expect.element(screen.getByRole("button", { name: "Done" })).toBeVisible();
    await expect
      .poll(() => document.querySelector("p[aria-live]")?.textContent)
      .toMatch(/^Placing Cannon:/);
  });

  it("keeps the game's link to a saved layout", async () => {
    const { screen } = await renderTools("/tools?view=layouts&th=10");
    await screen.getByRole("button", { name: "Start a layout" }).click();
    const field = screen.getByRole("textbox", { name: "Game link" });
    await field.fill("https://example.com/not-a-layout");
    await expect.element(screen.getByText("That isn't a layout link from the game.")).toBeVisible();

    await field.fill("https://link.clashofclans.com/fr?action=OpenLayout&id=TH16%3AHV%3AAAAAOQ");
    const open = screen.getByRole("link", { name: "Open in Clash of Clans" });
    await expect
      .element(open)
      .toHaveAttribute(
        "href",
        "https://link.clashofclans.com/en?action=OpenLayout&id=TH16%3AHV%3AAAAAOQ",
      );
    await expect.element(screen.getByText("This link is for Town Hall 16.")).toBeVisible();
    expect(Object.values(useLayouts.getState().layouts)[0]?.gameLink).toBe(
      "https://link.clashofclans.com/en?action=OpenLayout&id=TH16%3AHV%3AAAAAOQ",
    );

    await screen.getByRole("button", { name: "Forget link" }).click();
    await expect.element(screen.getByRole("textbox", { name: "Game link" })).toBeVisible();
    expect(Object.values(useLayouts.getState().layouts)[0]).not.toHaveProperty("gameLink");
  });

  it("generates a base, and another in its place", async () => {
    const { screen, router } = await renderTools("/tools?view=layouts&th=10");
    await screen.getByRole("button", { name: "Generate a base" }).click();
    await expect.element(screen.getByRole("application", { name: "Village map" })).toBeVisible();
    expect(router.state.location.search).toHaveProperty("layout");
    const saved = () => Object.values(useLayouts.getState().layouts)[0];
    expect(saved()).toMatchObject({ name: "Town Hall 10 base", townHall: 10 });
    const first = saved()?.placements ?? [];
    expect(first.length).toBeGreaterThan(100);
    await expect
      .element(screen.getByText(/^Every building is in reach of at least \d+ ground/))
      .toBeVisible();

    await screen.getByRole("button", { name: "Generate", exact: true }).click();
    await screen.getByRole("alertdialog").getByRole("button", { name: "Generate" }).click();
    await expect.poll(() => saved()?.placements).not.toEqual(first);
    expect(saved()?.placements.length).toBeGreaterThan(100);
  });

  it("draws a Builder Base a stage at a time, each with its own limits", async () => {
    const { screen } = await renderTools("/tools?view=layouts");
    await screen.getByRole("combobox", { name: "Village" }).click();
    await screen.getByRole("option", { name: "Builder Base" }).click();
    await screen.getByRole("combobox", { name: "Builder Hall" }).click();
    await screen.getByRole("option", { name: "Builder Hall 9" }).click();
    await screen.getByRole("button", { name: "Start a layout" }).click();
    const saved = () => Object.values(useLayouts.getState().layouts)[0];
    expect(saved()).toMatchObject({
      name: "Builder Hall 9 layout",
      townHall: 9,
      village: "builderBase",
    });
    await expect.element(screen.getByText("Defenses 0/14 · Traps 0/12")).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: /^Place Army Camp, 0 of 4/ }))
      .toBeVisible();
    // Stage 1 holds the Builder Hall; stage 2 has O.T.T.O's Outpost instead.
    await screen.getByRole("button", { name: "Stage 2", exact: true }).click();
    await expect.element(screen.getByText(/^0 of \d+ placed$/)).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: /^Place Army Camp, 0 of 2/ }))
      .toBeVisible();
    await screen.getByRole("button", { name: /^Place O\.T\.T\.O/ }).click();
    const map = screen.getByRole("application", { name: "Village map" });
    const box = map.element().getBoundingClientRect();
    await map.click({ position: { x: box.width / 2, y: box.height / 2 } });
    await expect.element(screen.getByText(/^1 of \d+ placed$/)).toBeVisible();
    await expect.poll(() => saved()?.placements.filter((p) => p.stage === 2)).toHaveLength(1);
    expect(saved()?.placements).toHaveLength(2);
    // Back on stage 1, the Builder Hall is still there and the outpost isn't.
    await screen.getByRole("button", { name: "Stage 1", exact: true }).click();
    await expect.element(screen.getByText(/^1 of \d+ placed$/)).toBeVisible();
  });

  it("generates a Builder Base with a base in each stage", async () => {
    const { screen } = await renderTools("/tools?view=layouts");
    await screen.getByRole("combobox", { name: "Village" }).click();
    await screen.getByRole("option", { name: "Builder Base" }).click();
    await screen.getByRole("button", { name: "Generate a base" }).click();
    await expect
      .element(screen.getByRole("button", { name: "Stage 2", exact: true }))
      .toBeVisible();
    const placements = Object.values(useLayouts.getState().layouts)[0]?.placements ?? [];
    expect(placements.filter((p) => p.stage === 2).length).toBeGreaterThan(20);
    expect(placements.filter((p) => !p.stage).length).toBeGreaterThan(60);
  });

  it("says when a shared link can't be read", async () => {
    const { screen } = await renderTools("/tools?view=layouts&share=nonsense");
    await expect.element(screen.getByText("This link's layout can't be read.")).toBeVisible();
  });
});

describe("the equipment ore planner", () => {
  beforeEach(() => {
    useEquipmentPlans.setState({ plans: {} });
  });

  it("adds up the ore to a goal and the weeks it takes", async () => {
    const { screen } = await renderTools("/tools?view=equipment&th=13");
    await expect.element(screen.getByRole("heading", { name: "Barbarian King" })).toBeVisible();
    await expect
      .element(screen.getByTestId("ore-weeks"))
      .toHaveTextContent("Set a goal to see how long it takes.");
    await screen.getByRole("combobox", { name: "Rage Vial now" }).click();
    await screen.getByRole("option", { name: "Level 1", exact: true }).click();
    await expect.element(screen.getByRole("listbox")).not.toBeInTheDocument();
    await screen.getByRole("combobox", { name: "Rage Vial goal" }).click();
    await screen.getByRole("option", { name: "Level 3", exact: true }).click();
    // Levels 2 and 3: 120 + 240 shiny, 20 glowy. Two wars won at TH13 pay 1,420 shiny, 60 glowy.
    await expect.element(screen.getByTestId("ore-weeks")).toHaveTextContent("About 1 week.");
    expect(useEquipmentPlans.getState().plans[NO_VILLAGE]?.pieces["rage-vial"]).toEqual({
      current: 1,
      target: 3,
    });

    await screen.getByRole("textbox", { name: "Clan wars" }).fill("0");
    await userEvent.keyboard("{Tab}");
    await expect
      .element(screen.getByTestId("ore-weeks"))
      .toHaveTextContent("Never, at this income.");
  });

  it("starts from the saved village's equipment and raises it to the max", async () => {
    const bundle = (await import("@cocoon/game-data/data/game-data.json"))
      .default as GameDataBundle;
    const id = (key: string) => bundle.items.find((i) => i.key === key)?.id ?? 0;
    const th13 = bundle.items.find((i) => i.key === "town-hall")?.id ?? 0;
    useVillages.getState().save({
      tag: "#EQUIP",
      buildings: [{ data: th13, lvl: 13 }],
      traps: [],
      units: [],
      siege_machines: [],
      spells: [],
      heroes: [],
      pets: [],
      guardians: [],
      buildings2: [],
      traps2: [],
      units2: [],
      heroes2: [],
      helpers: [],
      equipment: [
        { data: id("rage-vial"), lvl: 9 },
        { data: id("giant-gauntlet"), lvl: 5 },
      ],
    });
    const { screen } = await renderTools("/tools?view=equipment&th=13");
    await expect.element(screen.getByRole("heading", { name: "Barbarian King" })).toBeVisible();
    await expect
      .element(screen.getByRole("combobox", { name: "Rage Vial now" }))
      .toHaveTextContent("Level 9");
    await screen.getByRole("button", { name: "Max what you have" }).click();
    await expect
      .poll(() => useEquipmentPlans.getState().plans["#EQUIP"]?.pieces["rage-vial"]?.target)
      .toBeGreaterThan(9);
    expect(useEquipmentPlans.getState().plans["#EQUIP"]?.pieces["barbarian-puppet"]).toEqual({
      current: 0,
      target: 0,
    });
    await expect
      .poll(() => screen.getByTestId("ore-weeks").element().textContent)
      .toMatch(/^About \d+ weeks/);
  });
});

describe("the army builder's unit buttons", () => {
  it("tell screen readers the housing space and how many are in the army", async () => {
    const { screen } = await renderTools("/tools?th=16");
    const archer = screen.getByRole("button", { name: "Add Archer", exact: true });
    await expect.element(archer).toHaveAccessibleDescription("Housing space 1");
    await archer.click();
    await expect.element(archer).toHaveAccessibleDescription("In your army: ×1 Housing space 1");
  });
});
