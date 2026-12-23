import { VillageExport } from "@cocoon/core";
import bundleJson from "@cocoon/game-data/data/game-data.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { useRecentClans } from "./clans/recentClans";
import { useRecentPlayers } from "./players/recentPlayers";
import { createAppRouter } from "./router";
import { useVillageNames } from "./villageNames";
import { useVillages } from "./villages";

async function renderApp(path = "/") {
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
  useVillageNames.setState({ names: {} });
  useRecentPlayers.setState({ items: [] });
  useRecentClans.setState({ items: [] });
});

// Tests run at a phone's width unless they widen the window.
afterEach(async () => {
  await page.viewport(414, 896);
});

async function trySample() {
  const app = await renderApp();
  await app.screen.getByRole("button", { name: "Try it" }).click();
  await expect
    .element(app.screen.getByRole("heading", { level: 1, name: "Sample Town Hall 14" }))
    .toBeVisible();
  return app;
}

describe("the app", () => {
  it("offers sample villages up to the game's highest Town Hall", async () => {
    const top = bundleJson.items.find((item) => item.key === "town-hall")?.levels.length;
    const app = await renderApp();
    await app.screen.getByLabelText("Town Hall level").click();
    await expect
      .element(app.screen.getByRole("option", { name: `Town Hall ${top}`, exact: true }))
      .toBeVisible();
    await expect
      .element(app.screen.getByRole("option", { name: `Town Hall ${Number(top) + 1}` }))
      .not.toBeInTheDocument();
  });

  it("plans a sample village end to end", async () => {
    const { screen, router } = await trySample();
    expect(router.state.location.pathname).toBe("/villages/SAMPLE-TH14");
    // A sample's stand-in tag isn't a player to link to.
    await expect.element(screen.getByText("#SAMPLE-TH14")).toBeVisible();
    expect(screen.getByRole("link", { name: "#SAMPLE-TH14" }).elements()).toHaveLength(0);

    // Plan one Town Hall further. On a phone the settings start folded away.
    await screen.getByRole("button", { name: /Plan settings/ }).click();
    await screen.getByRole("combobox", { name: "Plan up to" }).click();
    await screen.getByRole("option", { name: "Town Hall 15" }).click();
    const tiles = screen.getByRole("region", { name: "Time to max" });
    await expect.element(tiles.getByText("14 → 15")).toBeVisible();
    expect(useVillages.getState().villages["#SAMPLE-TH14"]?.settings?.targetTownHall).toBe(15);
  });

  it("hands Books and Hammers to the longest upgrades", async () => {
    const { screen } = await trySample();
    await screen.getByRole("button", { name: /Plan settings/ }).click();
    const book = screen.getByLabelText("Book of Everything", { exact: true });
    await book.fill("2");
    await screen.getByLabelText("Hammer of Heroes", { exact: true }).click();
    const used = screen.getByRole("listitem").filter({ hasText: /^Book of Everything:/ });
    await expect.element(used.first()).toBeVisible();
    expect(used.all()).toHaveLength(2);
    await expect.element(screen.getByText(/2 books and hammers/)).toBeInTheDocument();
    expect(useVillages.getState().villages["#SAMPLE-TH14"]?.settings?.magicItems).toEqual({
      bookOfEverything: 2,
    });
  });

  it("puts the village's helpers to work, and can stop", async () => {
    const { screen } = await trySample();
    await screen.getByRole("button", { name: /Plan settings/ }).click();
    const apprentice = screen.getByRole("combobox", { name: "Builder's Apprentice" });
    await expect.element(apprentice).toHaveTextContent("Level 8");
    await expect.element(screen.getByText("8h off a builder's upgrade each day")).toBeVisible();
    await expect.element(screen.getByText(/helpers$/)).toBeInTheDocument();
    // A level picked here replaces the export's.
    await apprentice.click();
    await expect
      .element(screen.getByRole("option", { name: "Level 8 (from export)" }))
      .toBeVisible();
    await screen.getByRole("option", { name: "Level 5", exact: true }).click();
    await expect.element(screen.getByText("5h off a builder's upgrade each day")).toBeVisible();
    const apprenticeId = String(
      Object.keys(useVillages.getState().villages["#SAMPLE-TH14"]?.settings?.helperLevels ?? {})[0],
    );
    expect(useVillages.getState().villages["#SAMPLE-TH14"]?.settings?.helperLevels).toEqual({
      [apprenticeId]: 5,
    });
    const helpers = screen.getByRole("switch", { name: "Put my helpers to work every day" });
    await expect.element(helpers).toBeChecked();
    await helpers.click();
    await expect.element(helpers).not.toBeChecked();
    expect(useVillages.getState().villages["#SAMPLE-TH14"]?.settings?.helpers).toBe(false);
  });

  it("marks the boosts a plan counts on in the timeline", async () => {
    const { screen } = await trySample();
    await screen.getByRole("tab", { name: "Timeline" }).click();
    const legend = screen.getByRole("list", { name: "Legend" });
    await expect.element(legend.getByText("Boosts")).toBeVisible();
    // The Builder's Apprentice works on the first builder only.
    await expect
      .element(screen.getByRole("img", { name: /^Builder 1: \d+ upgrades, boosted \d+ times/ }))
      .toBeInTheDocument();
    await expect
      .element(screen.getByRole("img", { name: /^Builder 2: \d+ upgrades, free/ }))
      .toBeInTheDocument();
    // Without helpers or potions there is nothing to mark.
    await screen.getByRole("button", { name: /Plan settings/ }).click();
    await screen.getByRole("switch", { name: "Put my helpers to work every day" }).click();
    await expect.element(legend.getByText("Boosts")).not.toBeInTheDocument();
  });

  it("plans the Builder Base apart, with its own settings", async () => {
    const { screen, router } = await trySample();
    await screen.getByRole("tab", { name: "Builder Base" }).click();
    expect(router.state.location.search).toMatchObject({ village: "builder-base" });
    // A Town Hall 14 sample has Builder Hall 9.
    await expect.element(screen.getByText(/^Builder Hall 9 · #SAMPLE/)).toBeVisible();
    const times = screen.getByRole("region", { name: "Time to max" });
    await expect.element(times.getByText("Star Lab done in")).toBeVisible();
    await expect.element(times.getByText("Pets done in")).not.toBeInTheDocument();
    await expect.element(screen.getByRole("tab", { name: /Rush check/ })).not.toBeInTheDocument();

    // Its settings are its own: the Master Builder and O.T.T.O, no boosts.
    await screen.getByRole("button", { name: /Plan settings/ }).click();
    await expect
      .element(screen.getByText("Builder Hall 9 · 2 builders · Clock Tower"))
      .toBeInTheDocument();
    await expect.element(screen.getByText("Gold Pass builders")).not.toBeInTheDocument();
    // The Clock Tower's free boost is on until turned off.
    const tower = screen.getByRole("switch", { name: "Use its free boost every time it's ready" });
    await expect.element(tower).toBeChecked();
    const aboutTower = screen.getByRole("button", { name: "About Clock Tower" });
    await expect.element(aboutTower).toHaveAttribute("aria-haspopup");
    await aboutTower.click();
    await expect.element(screen.getByText(/× as fast for/)).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await tower.click();
    await expect.element(tower).not.toBeChecked();
    await expect.element(screen.getByText("Builder Hall 9 · 2 builders")).toBeInTheDocument();
    expect(useVillages.getState().villages["#SAMPLE-TH14"]?.settings?.builderBase).toEqual({
      clockTower: false,
    });
    await screen.getByLabelText("Plan up to").click();
    await screen.getByRole("option", { name: "Builder Hall 10" }).click();
    const settings = useVillages.getState().villages["#SAMPLE-TH14"]?.settings;
    expect(settings?.builderBase).toEqual({ clockTower: false, targetTownHall: 10 });
    expect(settings?.targetTownHall).toBeUndefined();
    await expect.element(times.getByText("9 → 10")).toBeVisible();

    // The Tracker follows the Builder Base too.
    await screen.getByRole("tab", { name: /Tracker/ }).click();
    const underway = screen.getByRole("region", { name: "Underway" });
    await expect.element(underway.getByText(/^Star Laboratory /)).toBeVisible();

    // Home is as it was.
    await screen.getByRole("tab", { name: "Home village" }).click();
    expect(router.state.location.search).toEqual({ view: "track" });
    await expect.element(underway.getByText(/^Laboratory /)).toBeVisible();
  });

  it("tracks upgrades started and finished, with undo", async () => {
    const { screen } = await trySample();
    await screen.getByRole("tab", { name: /Tracker/ }).click();
    const underway = screen.getByRole("region", { name: "Underway" });
    await expect.element(underway.getByText("Builders 3 of 6 free")).toBeVisible();
    await expect.element(underway.getByText(/≈ [\d,]+ gems to finish$/).first()).toBeVisible();

    // Start the first suggestion: it moves to Underway and takes a builder.
    const start = screen.getByRole("region", { name: "Start next" }).getByRole("button").first();
    const label = (await start.element().getAttribute("aria-label")) ?? "";
    const name = label.replace(/^Start /, "").replace(/ \d+ → \d+$/, "");
    await start.click();
    await expect
      .element(screen.getByText(`Started ${name} to level`, { exact: false }))
      .toBeVisible();
    await expect.element(underway.getByText("Builders 2 of 6 free")).toBeVisible();
    await expect.element(underway.getByText(name, { exact: false })).toBeVisible();

    // Undo puts it back.
    await screen.getByRole("button", { name: "Undo" }).click();
    await expect.element(underway.getByText("Builders 3 of 6 free")).toBeVisible();

    // Finishing one early levels it up and frees its builder.
    await underway.getByRole("button", { name: "Done" }).first().click();
    await expect.element(screen.getByText(/^Finished .* level \d+\.$/)).toBeVisible();
    await expect.element(underway.getByText("Builders 4 of 6 free")).toBeVisible();
  });

  it("plans and tracks supercharges on top of a building's top level", async () => {
    const id = (key: string) => bundleJson.items.find((item) => item.key === key)?.id ?? 0;
    useVillages.getState().save(
      VillageExport.parse({
        tag: "#SUPER",
        buildings: [
          { data: id("town-hall"), lvl: 17 },
          { data: id("monolith"), lvl: 4, supercharge: 1 },
        ],
      }),
    );
    const { screen } = await renderApp("/villages/SUPER");
    await screen.getByRole("tab", { name: /Upgrades/ }).click();
    const monolith = screen.getByRole("row", { name: /Monolith/ });
    await expect.element(monolith.getByText("4 · supercharge 1 → 2")).toBeVisible();

    await screen.getByRole("tab", { name: /Tracker/ }).click();
    await screen.getByRole("button", { name: "Start Monolith 4 · supercharge 2" }).first().click();
    await expect.element(screen.getByText("Started supercharge 2 on Monolith.")).toBeVisible();
    const underway = screen.getByRole("region", { name: "Underway" });
    await expect.element(underway.getByText("4 · supercharge 2")).toBeVisible();
    await underway.getByRole("button", { name: "Done" }).click();
    await expect.element(screen.getByText("Finished Monolith supercharge 2.")).toBeVisible();
    const saved = useVillages.getState().villages["#SUPER"]?.village.buildings;
    expect(saved?.find((e) => e.data === id("monolith"))).toMatchObject({ lvl: 4, supercharge: 2 });
  });

  it("runs a saved village's timers forward to now", async () => {
    const { screen } = await trySample();
    // Pretend the village was saved three days ago: its three upgrades at home have finished
    // since, and the one on its Builder Base.
    const saved = useVillages.getState().villages["#SAMPLE-TH14"];
    if (!saved) throw new Error("no sample");
    useVillages.setState({
      villages: {
        "#SAMPLE-TH14": {
          ...saved,
          village: { ...saved.village, timestamp: Math.floor(Date.now() / 1000) - 3 * 86_400 },
        },
      },
    });
    const notice = screen.getByRole("region", { name: "Finished since you saved" });
    await expect.element(notice.getByText(/4 upgrades finished/)).toBeVisible();
    await notice.getByRole("button", { name: "Got it" }).click();
    await expect.element(notice).not.toBeInTheDocument();
  });

  it("lists saved villages on the home page and removes one after confirming", async () => {
    const { screen, router } = await trySample();

    await screen.getByRole("link", { name: "Villages" }).click();
    await expect.element(screen.getByRole("heading", { name: "Your villages" })).toBeVisible();
    // The card says what both villages' workers are doing, Clock Tower included.
    const card = screen.getByRole("link", { name: /Sample Town Hall 14/ });
    await expect.element(card.getByText(/^3 of 6 builders free/)).toBeVisible();
    await expect.element(card.getByText("Builder Hall 9:")).toBeVisible();
    await expect.element(card.getByText(/star lab/)).toBeVisible();
    await expect.element(card.getByText(/Clock Tower (ready|in )/)).toBeVisible();
    await card.click();

    await screen.getByRole("button", { name: "Remove" }).click();
    await screen.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await expect.element(screen.getByRole("heading", { name: /Plan every upgrade/ })).toBeVisible();
    expect(router.state.location.pathname).toBe("/");
    expect(useVillages.getState().villages).toEqual({});
  });

  it("links a village's page and its walls to the tools", async () => {
    const { screen, router } = await trySample();
    await screen.getByRole("tab", { name: /^Upgrades/ }).click();
    await screen.getByRole("tab", { name: /^Walls/ }).click();
    await screen.getByRole("link", { name: "Wall", exact: true }).click();
    await expect
      .element(screen.getByRole("combobox", { name: "Fill in from" }))
      .toHaveTextContent("Sample Town Hall 14 · TH 14");
    expect(router.state.location.search).toMatchObject({ view: "walls" });
    await screen.getByRole("link", { name: "Open its plan" }).click();
    await screen
      .getByRole("navigation", { name: "Tools for this village" })
      .getByRole("link", { name: "Equipment" })
      .click();
    await expect.element(screen.getByRole("heading", { name: "Your equipment" })).toBeVisible();
  });

  it("keeps exports without a tag apart, or updates the one picked", async () => {
    const { screen, router } = await renderApp();
    const paste = async (lvl: number) => {
      await screen
        .getByLabelText("Village data")
        .fill(JSON.stringify({ buildings: [{ data: 1000001, lvl }] }));
    };
    const saved = () => Object.values(useVillages.getState().villages);
    await paste(9);
    await screen.getByRole("button", { name: "Save and plan" }).click();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Village 1" }))
      .toBeVisible();
    await router.navigate({ to: "/" });
    await paste(10);
    await screen.getByRole("button", { name: "Save and plan" }).click();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Village 2" }))
      .toBeVisible();
    await router.navigate({ to: "/" });
    await paste(11);
    await screen.getByRole("combobox", { name: "Save as" }).click();
    await screen.getByRole("option", { name: "Update Village 1" }).click();
    await screen.getByRole("button", { name: "Save and plan" }).click();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Village 1" }))
      .toBeVisible();
    expect(saved().map((v) => [v.label, v.village.buildings[0]?.lvl])).toEqual([
      ["Village 1", 11],
      ["Village 2", 10],
    ]);
  });

  it("names a saved village after its player and links the two", async () => {
    const player = (tag: string, name: string) => ({
      tag,
      name,
      expLevel: 200,
      townHallLevel: 9,
      trophies: 5100,
      bestTrophies: 5500,
      donations: 0,
      donationsReceived: 0,
      attackWins: 0,
      heroes: [],
      troops: [],
      spells: [],
      heroEquipment: [],
      labels: [],
      achievements: [],
    });
    const players: Record<string, unknown> = {
      "/api/players/%232PP": player("#2PP", "Chief"),
      "/api/players/%239QQ": player("#9QQ", "Stranger"),
    };
    const realFetch = window.fetch;
    const spy = vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
      const body = players[String(input)];
      return body ? Response.json(body) : realFetch(input, init);
    });
    try {
      useVillages
        .getState()
        .save(VillageExport.parse({ tag: "#2PP", buildings: [{ data: 1000001, lvl: 9 }] }));
      const { screen, router } = await renderApp("/players/2PP");
      await screen.getByRole("link", { name: "Open plan" }).click();
      await expect.element(screen.getByRole("heading", { level: 1, name: "Chief" })).toBeVisible();
      // Learning the name isn't a change to the village.
      expect(useVillages.getState().villages["#2PP"]?.label).toBe("#2PP");
      await router.navigate({ to: "/players/$tag", params: { tag: "9QQ" } });
      await expect.element(screen.getByRole("link", { name: "Add this village" })).toBeVisible();
    } finally {
      spy.mockRestore();
    }
  });

  it("says what each free builder should start", async () => {
    const { screen, router } = await trySample();
    const card = screen.getByRole("region", { name: "Do next" });
    const builders = card.getByRole("region", { name: "Builders" });
    await expect.element(builders.getByText("3 of 6 free")).toBeVisible();
    expect(builders.getByRole("listitem").elements().length).toBeGreaterThan(0);
    await card.getByRole("button", { name: "Mark as started" }).click();
    await expect.element(screen.getByRole("heading", { name: "Start next" })).toBeVisible();
    expect(router.state.location.search).toEqual({ view: "track" });
  });

  it("sums up several villages on the home page", async () => {
    const { screen, router } = await trySample();
    await router.navigate({ to: "/" });
    await expect.element(screen.getByRole("heading", { name: "Your villages" })).toBeVisible();
    // One village has its own card for this.
    await expect
      .element(screen.getByRole("region", { name: "All villages" }))
      .not.toBeInTheDocument();
    await screen.getByLabelText("Town Hall level").click();
    await screen.getByRole("option", { name: "Town Hall 12", exact: true }).click();
    await screen.getByRole("button", { name: "Try it" }).click();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Sample Town Hall 12" }))
      .toBeVisible();
    await router.navigate({ to: "/" });
    const all = screen.getByRole("region", { name: "All villages" });
    await expect.element(all).toBeVisible();
    const free = all.getByRole("region", { name: "Free now" });
    await expect
      .element(free.getByRole("link", { name: /^Sample Town Hall 12 · Builder Base/ }))
      .toBeVisible();
    await free
      .getByRole("link", { name: /^Sample Town Hall 14 .*3 builders/ })
      .first()
      .click();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Sample Town Hall 14" }))
      .toBeVisible();
    expect(router.state.location.search).toMatchObject({ view: "track" });
  });

  it("keeps the plan's section in the URL", async () => {
    const { screen, router } = await trySample();
    await expect.element(screen.getByRole("heading", { name: /Progress to max/ })).toBeVisible();

    await screen.getByRole("tab", { name: "Timeline" }).click();
    await expect.element(screen.getByRole("heading", { name: "Upgrade timeline" })).toBeVisible();
    await expect.element(screen.getByRole("region", { name: "Starting next" })).toBeVisible();
    await expect.element(screen.getByRole("region", { name: "Timeline chart" })).toBeVisible();
    expect(router.state.location.search).toEqual({ view: "timeline" });

    await router.navigate({
      to: "/villages/$villageSlug",
      params: { villageSlug: "SAMPLE-TH14" },
      search: { view: "upgrades" },
    });
    await expect.element(screen.getByRole("heading", { name: "Upgrades left" })).toBeVisible();
  });

  it("shows the plan settings in a sidebar on wide screens", async () => {
    await page.viewport(1280, 900);
    const { screen } = await trySample();
    await expect.element(screen.getByRole("heading", { name: "Plan settings" })).toBeVisible();
    await expect.element(screen.getByRole("combobox", { name: "Plan up to" })).toBeVisible();
  });

  it("cycles the colour theme", async () => {
    const { screen } = await renderApp();
    await screen.getByRole("button", { name: "Theme: match the system" }).click();
    expect(document.documentElement.dataset.theme).toBe("light");
    await screen.getByRole("button", { name: "Theme: light" }).click();
    expect(document.documentElement.dataset.theme).toBe("dark");
    await screen.getByRole("button", { name: "Theme: dark" }).click();
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("says when a village isn't saved in this browser", async () => {
    const { screen } = await renderApp("/villages/NOPE");
    await expect.element(screen.getByRole("heading", { name: "Village not found" })).toBeVisible();
  });

  it("shows a signed-in player their war, raid weekend and season", async () => {
    const soon = (hours: number) =>
      new Date(Date.now() + hours * 3_600_000).toISOString().replace(/[-:]/g, "");
    const member = (tag: string, attacks: number) => ({
      tag,
      name: tag,
      mapPosition: 1,
      attacks: Array.from({ length: attacks }, (_, i) => ({
        attackerTag: tag,
        defenderTag: "#X",
        stars: 2,
        destructionPercentage: 70,
        order: i + 1,
      })),
    });
    const responses: Record<string, unknown> = {
      "/api/auth/me": { account: { tag: "#2PP", name: "Chief" } },
      "/api/players/%232PP": {
        tag: "#2PP",
        name: "Chief",
        expLevel: 200,
        townHallLevel: 16,
        trophies: 5100,
        bestTrophies: 5500,
        donations: 1234,
        donationsReceived: 456,
        attackWins: 12,
        clan: { tag: "#2PP", name: "Rocks", clanLevel: 23 },
        heroes: [],
        troops: [],
        spells: [],
        heroEquipment: [],
        labels: [],
        achievements: [],
      },
      "/api/clans/%232PP/war": {
        state: "inWar",
        teamSize: 15,
        attacksPerMember: 2,
        startTime: soon(-3),
        endTime: soon(5),
        clan: {
          tag: "#2PP",
          name: "Rocks",
          stars: 20,
          attacks: 10,
          destructionPercentage: 60,
          members: [member("#2PP", 1)],
        },
        opponent: {
          tag: "#9QQ",
          name: "Foes",
          stars: 18,
          attacks: 9,
          destructionPercentage: 55,
          members: [],
        },
      },
      "/api/clans/%232PP/raids": [
        {
          state: "ongoing",
          startTime: soon(-24),
          endTime: soon(48),
          capitalTotalLoot: 120_000,
          raidsCompleted: 2,
          totalAttacks: 40,
          enemyDistrictsDestroyed: 12,
          offensiveReward: 0,
          defensiveReward: 0,
          members: [],
          attackLog: [],
          defenseLog: [],
        },
      ],
      "/api/villages/sync": { villages: [], removed: {} },
    };
    const fetchSpy = vi
      .spyOn(window, "fetch")
      .mockImplementation(async (input) => Response.json(responses[String(input)] ?? {}));
    try {
      const { screen } = await renderApp();
      await expect.element(screen.getByRole("heading", { name: "Hi, Chief" })).toBeVisible();
      const war = screen.getByRole("region", { name: "War" });
      await expect.element(war.getByText("1 of 2 attacks left")).toBeVisible();
      await expect.element(war.getByText(/^Ends in/)).toBeVisible();
      const raids = screen.getByRole("region", { name: "Raid weekend" });
      await expect.element(raids.getByText("5 of 5 attacks left")).toBeVisible();
      await expect.element(raids.getByText("120K")).toBeVisible();
      await expect
        .element(screen.getByRole("region", { name: "This season" }).getByText("1,234"))
        .toBeVisible();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("shows the league day when the war log is private", async () => {
    const responses: Record<string, [number, unknown]> = {
      "/api/auth/me": [200, { account: { tag: "#2PP", name: "Chief" } }],
      "/api/players/%232PP": [
        200,
        {
          tag: "#2PP",
          name: "Chief",
          expLevel: 200,
          townHallLevel: 16,
          trophies: 5100,
          bestTrophies: 5500,
          clan: { tag: "#2PP", name: "Rocks", clanLevel: 23 },
          heroes: [],
          troops: [],
          spells: [],
          heroEquipment: [],
          labels: [],
          achievements: [],
        },
      ],
      "/api/clans/%232PP/war": [403, { error: "forbidden", message: "Private war log." }],
      "/api/clans/%232PP/cwl": [
        200,
        {
          state: "inWar",
          season: "2027-01",
          clans: [],
          rounds: [
            {
              wars: [],
              ours: {
                warTag: "#W1",
                state: "inWar",
                teamSize: 15,
                attacksPerMember: 1,
                clan: {
                  tag: "#2PP",
                  name: "Rocks",
                  stars: 3,
                  attacks: 1,
                  destructionPercentage: 10,
                  members: [{ tag: "#2PP", name: "Chief", mapPosition: 1, attacks: [] }],
                },
                opponent: {
                  tag: "#9QQ",
                  name: "Foes",
                  stars: 0,
                  attacks: 0,
                  destructionPercentage: 0,
                  members: [],
                },
              },
            },
          ],
        },
      ],
      "/api/clans/%232PP/raids": [200, []],
      "/api/villages/sync": [200, { villages: [], removed: {} }],
    };
    const fetchSpy = vi.spyOn(window, "fetch").mockImplementation(async (input) => {
      const [status, body] = responses[String(input)] ?? [200, {}];
      return Response.json(body, { status });
    });
    try {
      const { screen } = await renderApp();
      const day = screen.getByRole("region", { name: "League day 1" });
      await expect.element(day.getByText("1 of 1 attack left")).toBeVisible();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("looks up the example player and shows their army against their Town Hall", async () => {
    const player = {
      tag: "#899QVV9",
      name: "Volcaronitee",
      expLevel: 187,
      townHallLevel: 14,
      trophies: 404,
      bestTrophies: 4321,
      warStars: 812,
      heroes: [{ name: "Barbarian King", level: 70, maxLevel: 115, village: "home" }],
      troops: [{ name: "Barbarian", level: 1, maxLevel: 12, village: "home" }],
      spells: [],
      heroEquipment: [],
      labels: [],
      achievements: [],
      clan: { tag: "#2PP", name: "Rocks", clanLevel: 23 },
    };
    const fetchSpy = vi
      .spyOn(window, "fetch")
      .mockImplementation(async () => Response.json(player));
    try {
      const { screen, router } = await renderApp("/players");
      await screen.getByRole("button", { name: "#899QVV9" }).click();
      await expect.element(screen.getByRole("heading", { name: /Volcaronitee/ })).toBeVisible();
      expect(router.state.location.pathname).toBe("/players/899QVV9");
      await expect
        .element(screen.getByRole("link", { name: /Rocks/ }))
        .toHaveAttribute("href", "/clans/2PP");
      const heroes = screen.getByRole("region", { name: "Heroes" });
      await expect.element(heroes.getByText("Barbarian King")).toBeVisible();
      const barracks = screen.getByRole("region", { name: "Barracks" });
      await expect.element(barracks.getByTitle("Barbarian: level 1 of 10")).toBeVisible();
      // Measured against Town Hall 13: a lone low King and a level 1 Barbarian are very rushed.
      const rush = screen.getByRole("region", { name: "Rush check: Town Hall 13" });
      await expect.element(rush.getByText("Rushed", { exact: true })).toBeVisible();
      await expect.element(rush.getByText(/^not unlocked/).first()).toBeVisible();
      // No Builder Base in this profile, so no village tabs.
      await expect
        .element(screen.getByRole("tab", { name: "Home village" }))
        .not.toBeInTheDocument();

      // The lookup is remembered, and offered again on the empty form.
      await router.navigate({ to: "/players" });
      await expect.element(screen.getByText("Recent lookups")).toBeVisible();
      await expect.element(screen.getByRole("link", { name: /Volcaronitee/ })).toBeVisible();
      await screen.getByRole("button", { name: "Clear" }).click();
      expect(useRecentPlayers.getState().items).toEqual([]);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("rejects an invalid player tag in the URL", async () => {
    const { screen } = await renderApp("/players/not-a-tag");
    await expect.element(screen.getByText("That isn't a valid player tag.")).toBeVisible();
  });

  it("has a not found page", async () => {
    const { screen } = await renderApp("/nowhere");
    await expect
      .element(screen.getByRole("heading", { name: "Nothing built here yet" }))
      .toBeVisible();
    await expect.element(screen.getByRole("link", { name: "Look up a player" })).toBeVisible();
  });

  describe("clan lookup", () => {
    const member = (tag: string, name: string, townHallLevel: number, clanRank: number) => ({
      tag,
      name,
      role: clanRank === 1 ? "leader" : "member",
      townHallLevel,
      expLevel: 100,
      trophies: 3000 - clanRank * 100,
      clanRank,
      donations: clanRank * 10,
      donationsReceived: 5,
    });
    const clan = {
      tag: "#2PP",
      name: "Rocks",
      clanLevel: 23,
      members: 3,
      warWins: 120,
      warTies: 3,
      warLosses: 40,
      labels: [],
      memberList: [
        member("#2PP", "Alpha", 16, 1),
        member("#2PQ", "Bravo", 14, 2),
        member("#2PR", "Charlie", 14, 3),
      ],
      clanCapital: {
        capitalHallLevel: 10,
        districts: [
          { id: 70000000, name: "Capital Peak", districtHallLevel: 10 },
          { id: 70000001, name: "Barbarian Camp", districtHallLevel: 5 },
          { id: 70000002, name: "Wizard Valley", districtHallLevel: 2 },
        ],
      },
    };

    const warMember = (tag: string, name: string, mapPosition: number, attacks: number) => ({
      tag,
      name,
      townhallLevel: 15,
      mapPosition,
      attacks: Array.from({ length: attacks }, (_, i) => ({
        attackerTag: tag,
        defenderTag: "#9Q",
        stars: 3 - i,
        destructionPercentage: 100 - i * 20,
        order: i + 1,
      })),
      opponentAttacks: 0,
    });
    const war = {
      state: "inWar",
      teamSize: 2,
      attacksPerMember: 2,
      endTime: "20991231T000000.000Z",
      clan: {
        tag: "#2PP",
        name: "Rocks",
        stars: 5,
        destructionPercentage: 90,
        attacks: 2,
        members: [warMember("#2PP", "Alpha", 1, 2), warMember("#2PQ", "Bravo", 2, 0)],
      },
      opponent: {
        tag: "#9QQ",
        name: "Pebbles",
        stars: 3,
        destructionPercentage: 50.5,
        attacks: 1,
        members: [warMember("#9Q", "Zed", 1, 1), warMember("#9R", "Yan", 2, 0)],
      },
    };
    const warLog = [
      {
        result: "win",
        endTime: "20261210T120000.000Z",
        teamSize: 15,
        clan: { stars: 40, destructionPercentage: 92 },
        opponent: { tag: "#8LL", name: "Boulders", stars: 31, destructionPercentage: 71 },
      },
      {
        result: null,
        endTime: "20261201T120000.000Z",
        teamSize: 15,
        clan: { stars: 30, destructionPercentage: 80 },
        opponent: { stars: 33, destructionPercentage: 85 },
      },
    ];

    const score = (tag: string, name: string, stars: number, destructionPercentage: number) => ({
      tag,
      name,
      stars,
      destructionPercentage,
      attacks: 2,
    });
    const league = {
      state: "inWar",
      season: "2026-12",
      clans: [
        { tag: "#2PP", name: "Rocks", clanLevel: 23, members: 15 },
        { tag: "#9QQ", name: "Pebbles", clanLevel: 10, members: 15 },
      ],
      rounds: [
        {
          // The API listed the clan second; its own copy below puts it first.
          wars: [
            {
              warTag: "#W1",
              state: "warEnded",
              clan: score("#9QQ", "Pebbles", 20, 60),
              opponent: score("#2PP", "Rocks", 25, 70),
            },
          ],
          ours: {
            ...war,
            state: "warEnded",
            warTag: "#W1",
            attacksPerMember: 1,
            clan: { ...war.clan, stars: 25, destructionPercentage: 70 },
            opponent: { ...war.opponent, stars: 20, destructionPercentage: 60 },
          },
        },
        {
          wars: [
            {
              warTag: "#W2",
              state: "inWar",
              clan: score("#2PP", "Rocks", 5, 90),
              opponent: score("#9QQ", "Pebbles", 3, 50.5),
            },
          ],
          ours: { ...war, warTag: "#W2", attacksPerMember: 1 },
        },
        { wars: [], ours: null },
      ],
    };
    const raider = (tag: string, name: string, attacks: number, looted: number) => ({
      tag,
      name,
      attacks,
      attackLimit: 5,
      bonusAttackLimit: attacks > 5 ? 1 : 0,
      capitalResourcesLooted: looted,
    });
    const raids = [
      {
        state: "ongoing",
        startTime: "20261218T070000.000Z",
        endTime: "20991221T070000.000Z",
        capitalTotalLoot: 26_000,
        raidsCompleted: 1,
        totalAttacks: 9,
        enemyDistrictsDestroyed: 8,
        offensiveReward: 0,
        defensiveReward: 0,
        members: [raider("#2PQ", "Bravo", 3, 6_000), raider("#2PR", "Charlie", 6, 20_000)],
        attackLog: [
          {
            defender: { tag: "#8LL", name: "Boulders", level: 8 },
            attackCount: 9,
            districtCount: 8,
            districtsDestroyed: 7,
            districts: [
              {
                id: 70000000,
                name: "Capital Peak",
                districtHallLevel: 9,
                destructionPercent: 100,
                stars: 3,
                attackCount: 3,
                totalLooted: 5_000,
              },
              {
                id: 70000006,
                name: "Golem Quarry",
                districtHallLevel: 4,
                destructionPercent: 40,
                stars: 1,
                attackCount: 1,
                totalLooted: 800,
              },
            ],
          },
        ],
        defenseLog: [],
      },
      {
        state: "ended",
        startTime: "20261211T070000.000Z",
        endTime: "20261214T070000.000Z",
        capitalTotalLoot: 50_000,
        raidsCompleted: 3,
        totalAttacks: 30,
        enemyDistrictsDestroyed: 20,
        offensiveReward: 700,
        defensiveReward: 300,
        members: [],
        attackLog: [],
        defenseLog: [
          {
            attacker: { tag: "#7UU", name: "Sappers", level: 9 },
            attackCount: 21,
            districtCount: 8,
            districtsDestroyed: 8,
            districts: [],
          },
        ],
      },
    ];

    const recorded = {
      trackedSince: "2026-11-01T12:00:00.000Z",
      warLogPrivate: false,
      wars: [
        {
          id: "20261219T120000.000Z",
          state: "inWar",
          endTime: "20261221T120000.000Z",
          teamSize: 15,
          opponent: { tag: "#2QQ", name: "Live Foes" },
          clan: { stars: 20, destructionPercentage: 50 },
          opponentScore: { stars: 18, destructionPercentage: 45 },
        },
        {
          id: "20261210T120000.000Z",
          state: "warEnded",
          endTime: "20261212T120000.000Z",
          teamSize: 15,
          opponent: { tag: "#2QR", name: "Old Foes" },
          clan: { stars: 40, destructionPercentage: 90 },
          opponentScore: { stars: 35, destructionPercentage: 80 },
        },
      ],
      members: [
        {
          tag: "#2PR",
          name: "Charlie",
          wars: 1,
          available: 2,
          attacks: 2,
          stars: 6,
          threeStars: 2,
          destruction: 200,
        },
        {
          tag: "#2PP",
          name: "Alpha",
          wars: 1,
          available: 2,
          attacks: 1,
          stars: 2,
          threeStars: 0,
          destruction: 70,
        },
      ],
      raids: [
        {
          startTime: "20261211T070000.000Z",
          endTime: "20261214T070000.000Z",
          state: "ended",
          capitalTotalLoot: 45_000,
          totalAttacks: 30,
          raiders: 6,
          offensiveReward: 600,
          defensiveReward: 100,
        },
      ],
      leagues: [
        {
          season: "2026-12",
          league: "Crystal League I",
          state: "ended",
          rank: 1,
          clans: 2,
          rounds: 1,
          stars: 33,
          wins: 1,
          losses: 0,
          ties: 0,
          played: 1,
          destruction: 90,
        },
      ],
    };

    const recordedLeague = {
      league: "Crystal League I",
      season: { ...league, state: "ended" },
      members: [
        {
          tag: "#2PP",
          name: "Alpha",
          wars: 1,
          available: 1,
          attacks: 1,
          stars: 3,
          threeStars: 1,
          destruction: 100,
        },
      ],
    };

    const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();
    const HOUR = 60 * 60 * 1000;
    const activity = {
      trackedSince: iso(30 * 24 * HOUR),
      games: { month: "2026-11", running: false },
      members: [
        {
          tag: "#2PP",
          name: "Alpha",
          role: "leader",
          townHallLevel: 17,
          firstSeen: iso(30 * 24 * HOUR),
          activeAt: iso(2 * HOUR),
          donations: 1200,
          received: 300,
          lastSeason: { donations: 5000, received: 900 },
          clanGames: 4000,
          capital: { gold: 25_000, from: "2026-11-20" },
        },
        {
          tag: "#2PR",
          name: "Charlie",
          role: "member",
          firstSeen: iso(30 * 24 * HOUR),
          activeAt: iso(10 * 24 * HOUR),
          donations: 0,
          received: 0,
          lastSeason: null,
          clanGames: 0,
          capital: null,
        },
      ],
      left: [{ tag: "#2PQ", name: "Gone", leftAt: iso(3 * 24 * HOUR) }],
    };

    function mockApi(
      clanData: object = clan,
      leagueData: object = league,
      { signedIn = false, tracked = false } = {},
    ) {
      let history: object = tracked
        ? recorded
        : {
            trackedSince: null,
            warLogPrivate: false,
            wars: [],
            members: [],
            raids: [],
            leagues: [],
          };
      return vi.spyOn(window, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        if (url === "/api/auth/me") {
          return Response.json({ account: signedIn ? { tag: "#2PR", name: "Charlie" } : null });
        }
        if (url.endsWith("/track")) {
          history = recorded;
          return Response.json(history);
        }
        if (url.endsWith("/history")) return Response.json(history);
        if (url.endsWith("/activity")) {
          return Response.json(
            tracked
              ? activity
              : { trackedSince: null, games: activity.games, members: [], left: [] },
          );
        }
        if (url.includes("/history/league/2026-12")) return Response.json(recordedLeague);
        if (url.endsWith("/war")) return Response.json(war);
        if (url.endsWith("/cwl")) return Response.json(leagueData);
        if (url.endsWith("/raids")) return Response.json(raids);
        if (url.endsWith("/warlog")) return Response.json(warLog);
        if (url.startsWith("/api/clans?")) {
          return Response.json([
            { tag: "#2PP", name: "Rocks", clanLevel: 23, members: 3, labels: [] },
          ]);
        }
        return Response.json(clanData);
      });
    }

    it("opens the example clan, filters members by Town Hall, and remembers it", async () => {
      await page.viewport(1280, 900);
      const fetchSpy = mockApi();
      try {
        const { screen, router } = await renderApp("/clans");
        await screen.getByRole("button", { name: "#2PP" }).click();
        await expect
          .element(screen.getByRole("heading", { name: /Rocks/, level: 2 }))
          .toBeVisible();
        expect(router.state.location.pathname).toBe("/clans/2PP");
        await expect.element(screen.getByText("3 drawn · 40 lost")).toBeVisible();

        const charlie = screen.getByRole("link", { name: /Charlie/ });
        await expect.element(charlie).toHaveAttribute("href", "/players/2PR");
        await screen.getByRole("button", { name: /Town Hall 16/ }).click();
        await expect.element(screen.getByText("Town Hall 16 members")).toBeVisible();
        await expect.element(charlie).not.toBeInTheDocument();
        await screen.getByRole("button", { name: "Show all" }).click();
        await expect.element(charlie).toBeVisible();

        // Sorting by donations puts the biggest donor first.
        await screen.getByRole("button", { name: "Donated" }).click();
        const firstRow = screen.getByRole("row").nth(1);
        await expect.poll(() => firstRow.element().textContent).toContain("Charlie");

        await router.navigate({ to: "/clans" });
        await expect.element(screen.getByRole("link", { name: /Rocks/ })).toBeVisible();
        expect(useRecentClans.getState().items[0]?.tag).toBe("#2PP");
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("shows the current war and the war log", async () => {
      const fetchSpy = mockApi();
      try {
        const { screen } = await renderApp("/clans/2PP?view=wars");
        const current = screen.getByRole("region", { name: "Battle day" });
        await expect.element(current.getByText(/2 v 2 · 2 attacks each · Ends in/)).toBeVisible();
        await expect.element(current.getByText("2/4 · 1/4 attacks")).toBeVisible();
        await expect.element(current.getByText("Attacks left: Bravo ×2")).toBeVisible();
        // Every player and clan named links to its page, except this clan's own.
        await expect
          .element(current.getByRole("link", { name: "Pebbles" }))
          .toHaveAttribute("href", "/clans/9QQ");
        expect(current.getByRole("link", { name: "Rocks" }).elements()).toHaveLength(0);
        // Bravo has attacks left, and is in the lineup.
        expect(current.getByRole("link", { name: "Bravo" }).elements()).toHaveLength(2);
        const ours = current.getByRole("region", { name: "Rocks lineup" });
        await expect
          .element(ours.getByRole("link", { name: "Alpha" }))
          .toHaveAttribute("href", "/players/2PP");
        await expect.element(ours.getByText("3 stars")).toBeInTheDocument();
        await expect.element(ours.getByText("Attack unused").first()).toBeInTheDocument();

        const log = screen.getByRole("region", { name: "War log" });
        await expect
          .element(log.getByText("Last 2 wars: 1 won · 0 lost · 1 league round"))
          .toBeVisible();
        await expect
          .element(log.getByRole("link", { name: "Boulders" }))
          .toHaveAttribute("href", "/clans/8LL");
        await expect.element(log.getByText("Clan War League")).toBeVisible();
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("says when a clan's wars are private, without asking for them", async () => {
      const fetchSpy = mockApi({
        ...clan,
        isWarLogPublic: false,
        warTies: undefined,
        warLosses: undefined,
      });
      try {
        const { screen } = await renderApp("/clans/2PP?view=wars");
        await expect.element(screen.getByText(/keeps its war log private/)).toBeVisible();
        const api = fetchSpy.mock.calls
          .map(([url]) => String(url))
          .filter((u) => u.startsWith("/api") && !u.startsWith("/api/auth"));
        expect(api).toEqual(["/api/clans/%232PP"]);
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("opens the league tab with the standings and each day's war", async () => {
      const fetchSpy = mockApi();
      try {
        const { screen, router } = await renderApp("/clans/2PP");
        await screen.getByRole("tab", { name: "League" }).click();
        expect(router.state.location.search).toEqual({ view: "league" });

        const table = screen.getByRole("region", { name: "Clan War League" });
        await expect.element(table.getByText("December 2026 · Day 2 of 3")).toBeVisible();
        // Rocks: 25 + 10 for the win + 5 so far today.
        const first = table.getByRole("row").nth(1);
        await expect.poll(() => first.element().textContent).toContain("Rocks40");
        await expect
          .element(table.getByRole("link", { name: "Pebbles" }))
          .toHaveAttribute("href", "/clans/9QQ");
        expect(table.getByRole("link", { name: "Rocks" }).elements()).toHaveLength(0);

        // Today's war first; the days before are a tab away.
        const today = screen.getByRole("region", { name: "Day 2 · Battle day" });
        await expect.element(today.getByText(/2 v 2 · 1 attack each/)).toBeVisible();
        await screen.getByRole("tab", { name: "Day 1 · W" }).click();
        await expect.element(screen.getByRole("region", { name: "Day 1 · War won" })).toBeVisible();
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("switches sections without jumping to the top of the page", async () => {
      await page.viewport(1280, 500);
      const fetchSpy = mockApi();
      try {
        const { screen, router } = await renderApp("/clans/2PP");
        const tab = screen.getByRole("tab", { name: "Wars" });
        await expect.element(tab).toBeVisible();
        window.scrollTo(0, 200);
        await expect.poll(() => window.scrollY).toBe(200);
        await tab.click();
        await expect.poll(() => router.state.location.search).toEqual({ view: "wars" });
        await expect.element(screen.getByRole("region", { name: "War log" })).toBeVisible();
        expect(window.scrollY).toBe(200);
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("says when the clan isn't in a league group", async () => {
      const fetchSpy = mockApi(clan, { state: "notInWar", clans: [], rounds: [] });
      try {
        const { screen } = await renderApp("/clans/2PP?view=league");
        await expect.element(screen.getByText(/isn't in a league group right now/)).toBeVisible();
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("shows this raid weekend and the ones before it", async () => {
      const fetchSpy = mockApi();
      try {
        const { screen } = await renderApp("/clans/2PP?view=raids");
        const weekend = screen.getByRole("region", { name: "Raid weekend" });
        await expect.element(weekend.getByText("26K")).toBeVisible();
        await expect.element(weekend.getByText("Haven't raided: Alpha")).toBeVisible();
        await expect
          .element(weekend.getByRole("link", { name: "Alpha" }))
          .toHaveAttribute("href", "/players/2PP");
        // One capital raided, a district short of destroyed.
        await expect.element(weekend.getByText("of 1 raided")).toBeVisible();

        const raiders = screen.getByRole("region", { name: "Raiders" });
        const first = raiders.getByRole("row").nth(1);
        await expect.poll(() => first.element().textContent).toContain("Charlie6/620,000");
        await expect
          .element(raiders.getByRole("link", { name: "Charlie" }))
          .toHaveAttribute("href", "/players/2PR");

        const raided = screen.getByRole("region", { name: "Capitals raided" });
        await expect.element(raided.getByText("7/8 districts")).toBeVisible();
        await expect.element(raided.getByText("Still standing: Golem Quarry (40%)")).toBeVisible();

        await screen.getByRole("tab", { name: "Dec 11" }).click();
        const before = screen.getByRole("region", { name: "Raid weekend over" });
        await expect.element(before.getByText("700")).toBeVisible();
        await expect
          .element(screen.getByRole("region", { name: "Defenses" }).getByText("Sappers"))
          .toBeVisible();
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("shows the capital's districts and the troops and spells their halls allow", async () => {
      const fetchSpy = mockApi();
      try {
        const { screen } = await renderApp("/clans/2PP?view=raids");
        await expect.element(screen.getByRole("tab", { name: "Capital" })).toBeVisible();
        const capital = screen.getByRole("region", { name: "Clan Capital" });
        const districts = capital.getByRole("list", { name: "Districts" });
        await expect.element(districts.getByText("Capital Hall 10")).toBeVisible();
        await expect.element(districts.getByText("District Hall 2/5")).toBeVisible();
        // Balloon Lagoon opens at Capital Hall 4 and the clan hasn't opened it.
        await expect.element(districts.getByText("Capital Hall 4")).toBeVisible();
        // Barbarian Camp's hall is maxed, so its troops are; Wizard Valley's is at 2.
        await expect.element(capital.getByTitle("Super Barbarian: level 5 of 5")).toBeVisible();
        await expect.element(capital.getByTitle("Super Wizard: level 2 of 5")).toBeVisible();
        await expect.element(capital.getByTitle("Rocket Balloons: level 0 of 5")).toBeVisible();
        await expect.element(capital.getByTitle("Healing Spell: level 2 of 5")).toBeVisible();
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("explains how to start recording a clan's history", async () => {
      const fetchSpy = mockApi();
      try {
        const { screen } = await renderApp("/clans/2PP?view=history");
        await expect.element(screen.getByText(/isn't recording Rocks yet/)).toBeVisible();
        await expect.element(screen.getByText(/Sign in with the button/)).toBeVisible();
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("starts recording for a signed-in member and shows what's recorded", async () => {
      const fetchSpy = mockApi(clan, league, { signedIn: true });
      try {
        const { screen } = await renderApp("/clans/2PP?view=history");
        await screen.getByRole("button", { name: "Start recording" }).click();
        await expect.element(screen.getByText(/Recording since/)).toBeVisible();
        expect(
          fetchSpy.mock.calls.some(
            ([url, init]) => String(url).endsWith("/track") && init?.method === "POST",
          ),
        ).toBe(true);

        const records = screen.getByRole("region", { name: "War records" });
        const first = records.getByRole("row").nth(1);
        await expect.poll(() => first.element().textContent).toContain("Charlie12/26");
        await expect.element(records.getByText(", 1 missed")).toBeInTheDocument();

        const wars = screen.getByRole("region", { name: "Recorded wars" });
        await expect.element(wars.getByText("2 recorded: 1 won · 0 lost")).toBeVisible();
        await expect.element(wars.getByText("Live")).toBeVisible();
        await expect
          .element(screen.getByRole("region", { name: "Recorded raid weekends" }).getByText("45K"))
          .toBeVisible();

        const seasons = screen.getByRole("region", { name: "League seasons" });
        const season = seasons.getByRole("button", { name: /December 2026/ });
        await expect.element(season).toHaveAttribute("aria-pressed", "true");
        await expect.element(season.getByText("1st of 2")).toBeVisible();
        await expect
          .element(
            screen
              .getByRole("region", { name: "Clan War League" })
              .getByText("December 2026 · Crystal League I · Final standings"),
          )
          .toBeVisible();
        const leagueRecords = screen.getByRole("region", { name: "League records" });
        await expect
          .poll(() => leagueRecords.getByRole("row").nth(1).element().textContent)
          .toContain("Alpha11/13");
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("shows who's active and who's gone quiet", async () => {
      const fetchSpy = mockApi(clan, league, { tracked: true });
      try {
        const { screen } = await renderApp("/clans/2PP?view=activity");
        const table = screen.getByRole("table", { name: "Members' activity" });
        const first = table.getByRole("row").nth(1);
        await expect.poll(() => first.element().textContent).toMatch(/^Alpha.*2h ago/);
        await expect.element(table.getByText("10d ago")).toBeVisible();
        await expect
          .element(screen.getByRole("region", { name: "Recently left" }).getByText("Gone"))
          .toBeVisible();

        // Sort by donations, then flip to fewest first.
        await table.getByRole("button", { name: "Donated" }).click();
        await table.getByRole("button", { name: "Donated" }).click();
        await expect.poll(() => first.element().textContent).toMatch(/^Charlie/);
        await expect
          .element(table.getByRole("columnheader", { name: "Donated" }))
          .toHaveAttribute("aria-sort", "ascending");
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("offers to start recording on the activity tab", async () => {
      const fetchSpy = mockApi();
      try {
        const { screen } = await renderApp("/clans/2PP?view=activity");
        await expect.element(screen.getByText(/isn't recording Rocks yet/)).toBeVisible();
        await expect.element(screen.getByRole("heading", { name: "Clan activity" })).toBeVisible();
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("searches clans by name", async () => {
      const fetchSpy = mockApi();
      try {
        const { screen, router } = await renderApp("/clans");
        await screen.getByRole("textbox", { name: "Clan tag or name" }).fill("rocks");
        await screen.getByRole("button", { name: "Look up" }).click();
        await expect.element(screen.getByRole("link", { name: /Rocks/ })).toBeVisible();
        expect(router.state.location.search).toEqual({ name: "rocks" });
        expect(fetchSpy.mock.calls.map(([url]) => String(url))).toContain("/api/clans?name=rocks");
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it("asks for a tag or a longer name", async () => {
      const { screen } = await renderApp("/clans");
      await screen.getByRole("textbox", { name: "Clan tag or name" }).fill("ab");
      await screen.getByRole("button", { name: "Look up" }).click();
      await expect.element(screen.getByText(/at least three letters/)).toBeVisible();
    });

    it("drops values it can't use from the URL", async () => {
      const fetchSpy = mockApi();
      try {
        const { router } = await renderApp("/clans?name=123");
        await expect.poll(() => router.state.location.search).toEqual({ name: "123" });
        await router.navigate({ to: "/tools", search: { th: "abc", view: "walls" } as never });
        expect(router.state.matches.at(-1)?.search).toEqual({ view: "walls", th: undefined });
      } finally {
        fetchSpy.mockRestore();
      }
    });
  });
});
